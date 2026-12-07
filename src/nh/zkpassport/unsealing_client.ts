import { nhsdk, getProcessorEndpoint } from "@nihilium/client-sdk";
import {
    generateSignalCommitments, getCommitments, verifySignalCommitments,
} from "@nihilium/client-sdk/zkpassport";
import { HASH_TIE_MODULE, PASSPORT_MODULE, nodeIdFor } from "./collection";
import { birthdateRangeFor, type PassportIdentity } from "./identity";

/**
 * Where a passport recovery has got to. Prefer this over matching on the progress strings, which are
 * free to change.
 */
export const ZKPassportUnsealPhase = {
    /** The request is ready; the user must scan their passport before anything else can happen. */
    AwaitingPassportProof: "awaiting_passport_proof",
    Preparing: "preparing",
    Unsealing: "unsealing",
    Done: "done",
} as const;
export type ZKPassportUnsealPhase =
    (typeof ZKPassportUnsealPhase)[keyof typeof ZKPassportUnsealPhase];

/** The half of `@zkpassport/sdk`'s SolidityVerifierParameters this needs. */
export interface PassportVerifierParameters {
    proofVerificationData: { vkeyHash: string; proof: string; publicInputs: string[] };
}

export interface ZKPassportUnsealingOptions {
    identity: PassportIdentity;
    network: number;
    onProgress?: (message: string) => void;
    onPhase?: (phase: ZKPassportUnsealPhase) => void;
    /**
     * Called when the ceremony settles on a bound value different from the one already handed out —
     * i.e. a resume adopting its persisted preimage. The QR on screen is stale at that point and
     * must be redrawn, or the user scans against a value nothing is bound to.
     */
    onRequestUpdate?: (customData: string) => void;
}

interface UnsealScenarioState {
    hashTiedPreimage?: string;
}

/**
 * ZKPassport + HashTie recovery.
 *
 * Kept in step with `@nihilium/recovery-condition-zkpassport/src/unsealing.ts`. The unseal path is
 * `[opening -> HashTie -> ZKPassportBirthdate]`: the passport proof's custom_data is bound to
 * HashTie's tied_hash, and HashTie ties that hash to the seal-wide metadata root hash — so the value
 * the phone is asked to bind to is the same for every processor, and one scan serves all k.
 */
export class ZKPassportUnsealingClient extends nhsdk.NihiliumUnsealingClient {
    private readonly identity: PassportIdentity;
    private readonly onPhase: (phase: ZKPassportUnsealPhase) => void;
    private readonly reportProgress: (message: string) => void;
    private readonly onRequestUpdate: ((customData: string) => void) | undefined;
    /** The bound value already handed to the host, so a resume can notice it has gone stale. */
    private surfaced: string | undefined;

    /**
     * Held here and not only in scenario state: the UI needs the bound value to build the QR code,
     * and it needs it *before* start_unsealing has created the state to persist into.
     */
    private preimage: string | undefined;
    private passportProof: PassportVerifierParameters | undefined;
    private readonly passportProofPromise: Promise<PassportVerifierParameters>;
    private passportProofResolve: ((p: PassportVerifierParameters) => void) | undefined;

    constructor(
        seal: nhsdk.types.NihiliumSeal,
        processors: nhsdk.types.ProcessorEndpoint[],
        dataStreams: nhsdk.IDualDataStream[],
        address_map: nhsdk.types.AddressMap,
        opts: ZKPassportUnsealingOptions,
    ) {
        super(seal, processors, dataStreams, { address_map });
        this.identity = opts.identity;
        this.reportProgress = opts.onProgress ?? (() => { /* noop */ });
        this.onPhase = opts.onPhase ?? (() => { /* noop */ });
        this.onRequestUpdate = opts.onRequestUpdate;
        this.passportProofPromise = new Promise((resolve) => { this.passportProofResolve = resolve; });
    }

    /**
     * Build a client from a stored seal, resolving the processors and datastreams it records.
     *
     * Unsealing is never paid, so the processor address is a placeholder -- same as the upstream
     * zkEmail client, which this mirrors.
     */
    static async fromSeal(
        seal: nhsdk.types.NihiliumSeal,
        opts: ZKPassportUnsealingOptions,
    ): Promise<ZKPassportUnsealingClient> {
        const processors = await Promise.all(seal.packages.map((pkg) =>
            getProcessorEndpoint({
                url: pkg.public_package.processor_url,
                name: "Processor",
                ethAddress: "0x0000000000000000000000000000000000000000",
                is_tor: false,
                jurisdiction: "US",
                stake: 0n,
            })));
        const urls = Array.from(
            new Set(seal.packages.flatMap((pkg) => pkg.public_package.data_stream_urls)));
        const dataStreams = urls.map((url) => new nhsdk.DataStreamClient(url));
        await Promise.all(dataStreams.map((d) => d.initialize()));

        return new ZKPassportUnsealingClient(
            seal, processors, dataStreams, nhsdk.toAddressMap(opts.network), opts);
    }

    /**
     * The value the ZKPassport request must bind custom_data to.
     *
     * Callable before the ceremony starts, which is the point: the QR code has to be on screen and
     * the human has to scan before any processor round-trip. Prefers a persisted preimage on resume,
     * so a resumed recovery does not ask for a second scan of the same document.
     */
    async boundCustomData(): Promise<string> {
        this.preimage ??= nhsdk.cryptoTools.generateRandom248BitNumber().toString();
        this.surfaced = this.tiedHashOf(this.preimage);
        return this.surfaced;
    }

    /** `hashTieDigest(preimage)`, padded — what both the QR and the HashTie proof are about. */
    private tiedHashOf(preimage: string): string {
        return nhsdk.utils.toPaddedHex(
            nhsdk.cryptoTools.hashTools.hashTieDigest(BigInt(preimage)));
    }

    /**
     * Settle which preimage this ceremony uses, once the persisted state is readable.
     *
     * The persisted value wins. `boundCustomData()` runs before `start_unsealing` has loaded that
     * state, so it mints a fresh preimage; writing that over a resumable ceremony would void a scan
     * the user already gave and ask for another, with nothing on screen to explain why.
     */
    private async settlePreimage(): Promise<string> {
        const persisted = this.getScenarioState<UnsealScenarioState>().hashTiedPreimage;
        if (persisted) this.preimage = persisted;
        this.preimage ??= nhsdk.cryptoTools.generateRandom248BitNumber().toString();
        await this.setScenarioState({ hashTiedPreimage: this.preimage });
        return this.tiedHashOf(this.preimage);
    }

    /**
     * Hand in the proof the ZKPassport app produced.
     *
     * Checked against the committed identity here rather than only inside the module, so a mistyped
     * date of birth is a sentence the user can act on instead of an opaque failure several processor
     * round-trips later. The module checks again; that is the last line of defence, not the first.
     */
    async setPassportProof(params: PassportVerifierParameters): Promise<void> {
        const commitments = await this.commitments();
        if (!verifySignalCommitments(commitments, params.proofVerificationData.publicInputs)) {
            throw new Error(
                "This passport does not match the name and date of birth this vault was sealed for.");
        }
        this.passportProof = params;
        this.passportProofResolve?.(params);
    }

    async unseal(): Promise<string> {
        const blob = this.seal.shared_proving_hints?.encrypted_value as
            nhsdk.VaultEncryptedBlob | undefined;
        if (!blob) throw new Error("This seal carries no encrypted value.");

        const threshold = this.seal.fdt_seal.threshold;
        this.reportProgress("Unsealing across processors...");
        await this.start_unsealing(Array.from({ length: threshold }, (_, i) => i));
        const value = await this.decrypt_vault_blob_to_string(blob);
        this.onPhase(ZKPassportUnsealPhase.Done);
        return value;
    }

    private async commitments() {
        return generateSignalCommitments({
            birthdate: birthdateRangeFor(this.identity.birthdate),
            firstname: this.identity.firstname,
            lastname: this.identity.lastname,
            customData: this.preimage ? this.tiedHashOf(this.preimage)
                                      : await this.boundCustomData(),
        });
    }

    /**
     * Settle the bound value, wait for the human, and only then resolve the proving timestamp.
     *
     * Scan-first, for the same reason the zkEmail client sends its email first: the anchoring wait is
     * slow and independent of the scan, so overlapping them beats stacking them. Under this
     * collection the bound value needs no anchoring at all, so the QR code can go up immediately.
     */
    protected override async prepareProofProduction(): Promise<void> {
        this.onPhase(ZKPassportUnsealPhase.Preparing);
        const customData = await this.settlePreimage();
        if (customData !== this.surfaced) this.onRequestUpdate?.(customData);

        if (!this.passportProof) {
            this.onPhase(ZKPassportUnsealPhase.AwaitingPassportProof);
            await this.passportProofPromise;
        }

        this.onPhase(ZKPassportUnsealPhase.Unsealing);
        await this.waitForProvingTimestamp();
    }

    /**
     * Keyed by node id with a module-name fallback. Note the passport module's shape is
     * `{commitments, zkpassport_proof, zkpassport_signals, vkey_hash}` — not zkEmail's
     * `{proof, publicSignals}`; wrong keys are not an error, the module just produces over undefined.
     */
    protected override buildResolvers(): nhsdk.UnsealResolvers {
        const hashTie = async () => ({ preimage: this.preimage! });
        const passport = async () => {
            const proof = this.passportProof ?? await this.passportProofPromise;
            return {
                commitments: getCommitments(await this.commitments()),
                zkpassport_proof: proof.proofVerificationData.proof,
                zkpassport_signals: proof.proofVerificationData.publicInputs,
                vkey_hash: proof.proofVerificationData.vkeyHash,
            };
        };
        return {
            [HASH_TIE_MODULE]: hashTie,
            [nodeIdFor(HASH_TIE_MODULE)]: hashTie,
            [PASSPORT_MODULE]: passport,
            [nodeIdFor(PASSPORT_MODULE)]: passport,
        };
    }
}
