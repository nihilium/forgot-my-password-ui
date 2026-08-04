import {
    nhsdk,
    getFullProcessors,
    setApiEndpoint,
} from "@nihilium/client-sdk";
import {
    ZKEmailSealingClient,
    ZKEmailUnsealingClient,
    ZKEmailUnsealPhase,
} from "@nihilium/client-sdk/scenarios/zkemail";

const emailServiceUrl = (import.meta as any).env.VITE_EMAIL_SERVICE_URL as string;
const apiUrl = (import.meta as any).env.VITE_BASE_API_URL;
const network = Number((import.meta as any).env.VITE_NETWORK_ID);
setApiEndpoint(apiUrl);

// Debug: reuse a single processor for every package slot, so k-of-n can be exercised against a
// single-processor registry. Off by default (real k-of-n across distinct registry processors).
const DEBUG_SINGLE_PROCESSOR = (import.meta as any).env.VITE_DEBUG_SINGLE_PROCESSOR === "true";
const DEBUG_PROCESSOR_COUNT = Number((import.meta as any).env.VITE_DEBUG_PROCESSOR_COUNT ?? 3);

export { ZKEmailUnsealPhase };

/**
 * In debug mode every package slot points at the first registry processor, so k-of-n can be tested
 * without a multi-processor registry (each package still gets its own reveal value and key). Normal
 * mode lets the SDK select from the registry.
 */
async function debugProcessors(threshold: number): Promise<nhsdk.types.ProcessorEndpoint[] | undefined> {
    if (!DEBUG_SINGLE_PROCESSOR) {
        return undefined;
    }
    const all = await getFullProcessors();
    if (all.length === 0) {
        throw new Error("No processors available from the registry");
    }
    return Array.from({ length: Math.max(threshold, DEBUG_PROCESSOR_COUNT) }, () => all[0]);
}

/**
 * Seal a value behind the ZKEmail recovery conditions.
 *
 * Sealing mints a vault keypair: the private key is what the k-of-n threshold protects, and the value
 * is encrypted to the public key. The returned seal carries the public key, the encrypted value and
 * the recovery email, so the .nh file is everything a recovery needs.
 */
export async function getZKEmailSeal(
    email: string,
    value: string,
    opts: {
        threshold: number;
        /** Structured progress — one ZK proof per processor, so this is what a bar is driven from. */
        onSealProgress?: (event: nhsdk.SealProgressEvent) => void;
        onProgress?: (message: string) => void;
    } = { threshold: 1 },
): Promise<nhsdk.types.NihiliumSeal> {
    const API_KEY = (import.meta as any).env.VITE_API_KEY;
    const client = await ZKEmailSealingClient.create({

        email,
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
 * Recover the sealed value. The client runs the whole recovery-email exchange and threshold proof
 * production internally; progress is surfaced through the callbacks.
 */
export async function unsealZKEmail(
    seal: nhsdk.types.NihiliumSeal,
    callback: (update: string) => void,
    onPhase?: (phase: ZKEmailUnsealPhase) => void,
): Promise<string> {
    const client = await ZKEmailUnsealingClient.fromSeal(seal, {
        emailServiceUrl,
        network,
        onProgress: callback,
        onPhase,
    });
    return client.unseal();
}
