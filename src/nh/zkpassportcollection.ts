import { nhsdk, getFullProcessors, setApiEndpoint } from "@nihilium/client-sdk";
import { ZKPassportSealingClient } from "./zkpassport/sealing_client";
import {
    ZKPassportUnsealPhase, ZKPassportUnsealingClient,
    type PassportVerifierParameters,
} from "./zkpassport/unsealing_client";
import { PASSPORT_MODULE } from "./zkpassport/collection";
import type { PassportIdentity } from "./zkpassport/identity";

/**
 * The passport condition, in the same shape `zkemailcollection.ts` exposes the email one: a
 * `get…Seal` and an `unseal…`, so `NihiliumVault` can branch on the method without knowing how
 * either is driven.
 */

const apiUrl = (import.meta as any).env.VITE_BASE_API_URL;
const network = Number((import.meta as any).env.VITE_NETWORK_ID);
setApiEndpoint(apiUrl);

const DEBUG_SINGLE_PROCESSOR = (import.meta as any).env.VITE_DEBUG_SINGLE_PROCESSOR === "true";
const DEBUG_PROCESSOR_COUNT = Number((import.meta as any).env.VITE_DEBUG_PROCESSOR_COUNT ?? 3);

export { ZKPassportUnsealPhase };
export type { PassportIdentity, PassportVerifierParameters };
export { identityError, normalizeBirthdate } from "./zkpassport/identity";

/** Same debug affordance as the email path: every slot points at the first registry processor. */
async function debugProcessors(threshold: number): Promise<nhsdk.types.ProcessorEndpoint[] | undefined> {
    if (!DEBUG_SINGLE_PROCESSOR) return undefined;
    const all = await getFullProcessors();
    if (all.length === 0) throw new Error("No processors available from the registry");
    return Array.from({ length: Math.max(threshold, DEBUG_PROCESSOR_COUNT) }, () => all[0]);
}

/**
 * Seal a value behind a passport proving an exact date of birth and a name.
 *
 * Note what the resulting `.nh` file does *not* contain: the identity. A recovery needs the seal
 * **and** the name and date of birth re-entered, which is deliberate — see `sealing_client.ts`.
 */
export async function getZKPassportSeal(
    identity: PassportIdentity,
    value: string,
    opts: {
        threshold: number;
        onSealProgress?: (event: nhsdk.SealProgressEvent) => void;
        onProgress?: (message: string) => void;
    } = { threshold: 1 },
): Promise<nhsdk.types.NihiliumSeal> {
    const API_KEY = (import.meta as any).env.VITE_API_KEY;
    const client = await ZKPassportSealingClient.create({
        identity,
        threshold: opts.threshold,
        network,
        processors: await debugProcessors(opts.threshold),
        payment: new nhsdk.NihiliumPaymentProviderClientAPIKEY_DO_NOT_USE(apiUrl, API_KEY),
        onSealProgress: opts.onSealProgress,
        onProgress: opts.onProgress,
    });
    return client.seal(value);
}

/**
 * Recover a passport-sealed value.
 *
 * `onRequest` is handed the value the ZKPassport query must bind `custom_data` to, plus the callback
 * that submits the resulting proof. It fires before any processor round-trip, because the scan is
 * the slow part and nothing else can proceed without it.
 */
export async function unsealZKPassport(
    seal: nhsdk.types.NihiliumSeal,
    identity: PassportIdentity,
    onRequest: (
        request: PassportIdentity & { customData: string },
        submit: (proof: PassportVerifierParameters) => Promise<void>,
    ) => void,
    onProgress: (message: string) => void,
    onPhase?: (phase: ZKPassportUnsealPhase) => void,
): Promise<string> {
    const client = await ZKPassportUnsealingClient.fromSeal(seal, {
        identity, network, onProgress, onPhase,
        // A resume adopts its persisted preimage, which may differ from the value handed out below.
        // Redraw when that happens, or the user scans against a value nothing is bound to.
        onRequestUpdate: (customData) =>
            onRequest({ ...identity, customData }, (proof) => client.setPassportProof(proof)),
    });
    onRequest(
        { ...identity, customData: await client.boundCustomData() },
        (proof) => client.setPassportProof(proof),
    );
    return client.unseal();
}

/**
 * Which condition a stored `.nh` was sealed behind.
 *
 * Read off the seal rather than asked of the user: both recovery paths start by loading a file, and
 * the file already knows. An older email seal keeps working untouched.
 */
export function detectCondition(seal: nhsdk.types.NihiliumSeal): "zkemail" | "zkpassport" | "unknown" {
    const nodes = (seal as any)?.packages?.[0]?.private_package?.unseal_template
        ?.compiled_collection?.collection_export?.nodes as { module_name: string }[] | undefined;
    if (!Array.isArray(nodes)) return "unknown";
    if (nodes.some((n) => n.module_name === PASSPORT_MODULE)) return "zkpassport";
    if (nodes.some((n) => n.module_name === "ZKEmailModule")) return "zkemail";
    return "unknown";
}
