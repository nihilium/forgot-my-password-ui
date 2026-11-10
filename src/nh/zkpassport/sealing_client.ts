import { nhsdk, getFullProcessors, getFullDatastreams } from "@nihilium/client-sdk";
import { generateSignalCommitments, getMerkleCommitment } from "@nihilium/client-sdk/zkpassport";
import { DATA_STREAM_ID, PASSPORT_MODULE, buildPassportTemplate, nodeIdFor } from "./collection";
import { birthdateRangeFor, type PassportIdentity } from "./identity";

export interface ZKPassportSealingOptions {
    identity: PassportIdentity;
    threshold: number;
    network: number;
    processors?: nhsdk.types.ProcessorEndpoint[];
    payment?: nhsdk.PaymentProvider;
    onSealProgress?: (event: nhsdk.SealProgressEvent) => void;
    onProgress?: (message: string) => void;
}

interface SealScenarioState {
    encrypted_value?: unknown;
}

/**
 * Seals a value behind a ZKPassport birthdate condition.
 *
 * The same shape as upstream's `ZKEmailSealingClient`, because there is no upstream passport
 * scenario: `@nihilium/core` ships the module and the commitment helpers and deliberately leaves the
 * collection and the clients to the application.
 *
 * Sealing mints a vault keypair; the private half is what the k-of-n threshold protects, and the
 * value is encrypted to the public half. The resulting `.nh` file is everything a recovery needs —
 * except the identity, which is never written into it.
 */
export class ZKPassportSealingClient extends nhsdk.NihiliumSealingClient {
    private readonly identity: PassportIdentity;
    private readonly onProgress: (message: string) => void;
    private pendingValue: string | Uint8Array | undefined;

    private constructor(
        processors: nhsdk.types.ProcessorEndpoint[],
        dataStreams: nhsdk.IDualDataStream[],
        template: nhsdk.types.UnsealConditionTemplate,
        opts: ZKPassportSealingOptions,
    ) {
        super(processors, dataStreams, template, opts.threshold, opts.payment);
        this.identity = opts.identity;
        this.onProgress = opts.onProgress ?? (() => { /* noop */ });
        this.on((event) => opts.onSealProgress?.(event));
    }

    static async create(opts: ZKPassportSealingOptions): Promise<ZKPassportSealingClient> {
        const processors = opts.processors ?? (await getFullProcessors()).slice(0, opts.threshold);
        if (processors.length < opts.threshold) {
            throw new Error(
                `Need at least ${opts.threshold} processors to seal, found ${processors.length}`);
        }
        const dataStreams = [(await getFullDatastreams())[0]];
        // Constructing a stream does not fetch its address; initialize() does, and an uninitialized
        // one compiles an empty data-root address that only fails much later.
        for (const stream of dataStreams) {
            if (!stream.getAddress()) await stream.initialize();
        }
        return new ZKPassportSealingClient(
            processors, dataStreams, buildPassportTemplate(opts.network), opts);
    }

    /**
     * The root over every signal the passport is allowed to disclose: the exact date of birth (one
     * candidate, since the sealer chose it) and the name (several, because the sealer cannot know
     * which MRZ encoding a given passport uses).
     */
    private async merkleDataCommitment(): Promise<bigint> {
        const commitments = await generateSignalCommitments({
            birthdate: birthdateRangeFor(this.identity.birthdate),
            firstname: this.identity.firstname,
            lastname: this.identity.lastname,
        });
        if (!commitments.firstname) {
            throw new Error(
                "The commitment set has no name candidates, so the passport's name could never be " +
                "proven a member of it. This seal would be unopenable.");
        }
        return BigInt(getMerkleCommitment(commitments).root);
    }

    async seal(value: string | Uint8Array): Promise<nhsdk.types.NihiliumSeal> {
        const dataStreamAddress = this.dataStreams[0].getAddress();
        if (!dataStreamAddress) {
            throw new Error("Data stream has no address — let ZKPassportSealingClient.create() resolve it");
        }
        this.pendingValue = value;
        this.onProgress("Sealing across processors...");
        // No metadata root argument: the base generates a fresh 248-bit random, which is exactly what
        // this collection needs. The passport proof binds to its hash, so a caller-supplied root would
        // make that binding predictable and reusable across seals.
        return this.start_sealing(
            nhsdk.cryptoTools.generateRandom248BitNumber(),
            { [`${nodeIdFor(PASSPORT_MODULE)}:merkle_data_commitment`]: await this.merkleDataCommitment() },
            { [DATA_STREAM_ID]: dataStreamAddress },
        );
    }

    /**
     * Encrypt the value to the vault public key, once it exists and before the seal is assembled.
     * Skipped on a resume that already has the blob, so the same ciphertext is re-embedded rather
     * than re-encrypted under a fresh ephemeral key.
     */
    protected override async prepareSeal(): Promise<void> {
        if (this.getScenarioState<SealScenarioState>().encrypted_value) return;
        if (this.pendingValue === undefined) {
            throw new Error("ZKPassportSealingClient: no value to seal; call seal(value)");
        }
        const encrypted_value =
            await nhsdk.encryptForVault(this.get_vault_public_key(), this.pendingValue);
        await this.setScenarioState({ encrypted_value });
    }

    /**
     * What the seal records. The encrypted value, and **not** the identity.
     *
     * An email address in a seal identifies an account; a name and an exact date of birth identify a
     * person, and a person cannot rotate either one. A `.nh` file is downloaded, mailed to oneself
     * and dropped in cloud storage, so putting the identity in it makes every copy a permanent
     * disclosure. The recovering user re-enters their own details, and a wrong entry fails locally
     * against the commitment rather than opaquely on chain.
     */
    protected override buildSharedProvingHints(): Record<string, unknown> {
        return { encrypted_value: this.getScenarioState<SealScenarioState>().encrypted_value };
    }
}
