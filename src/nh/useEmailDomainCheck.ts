import { useCallback, useEffect, useRef, useState } from "react";
import { checkEmailDomain, domainOf, domainVerdict } from "@nihilium/client-sdk/scenarios/zkemail";
import type { ZKEmailDomainCheck } from "@nihilium/client-sdk/scenarios/zkemail";

const emailServiceUrl = (import.meta as any).env.VITE_EMAIL_SERVICE_URL as string;

/** Where a user sends any email to get their domain's DKIM key into the registry. */
export const REGISTER_EMAIL = "recovery@nihilium.io";

export type DomainCheckState =
  /** Nothing to check yet — the field is empty or not yet a plausible address. */
  | "idle"
  | "checking"
  /** The four verdicts the registry answer maps to (see the SDK's domainVerdict). */
  | "eligible"
  | "needs_registration"
  | "unverified"
  | "unsupported"
  /** The registry could not be reached. Not evidence either way; deliberately non-blocking. */
  | "error";

export type DomainCheck = {
  state: DomainCheckState;
  domain?: string;
  /** True while the answer is unusable for sealing — drives the Seal button. */
  blocking: boolean;
  recheck: () => void;
};

/** A plausible address to spend a request on: something@something.tld. */
function looksLikeAddress(email: string): boolean {
  const at = email.lastIndexOf("@");
  return at > 0 && /^[^\s@]+\.[^\s@.]{2,}$/.test(email.slice(at + 1).trim());
}

function stateFor(result: ZKEmailDomainCheck): DomainCheckState {
  // The recoverability rule lives in the SDK, next to the field definitions it reads.
  return domainVerdict(result);
}

/**
 * Ask the recovery service whether an address can be recovered, as the user types.
 *
 * This runs before sealing because it is the only moment it can help: a seal against a domain that
 * cannot be proven produces a vault nobody can ever open, and that failure would otherwise surface at
 * recovery time, when nothing can be done about it.
 */
export function useEmailDomainCheck(email: string): DomainCheck {
  const [state, setState] = useState<DomainCheckState>("idle");
  const [domain, setDomain] = useState<string | undefined>(undefined);
  // Answers keyed by domain, so editing the local part of an address costs no request.
  const cache = useRef(new Map<string, ZKEmailDomainCheck>());
  const [nonce, setNonce] = useState(0);

  const recheck = useCallback(() => {
    if (looksLikeAddress(email)) {
      cache.current.delete(domainOf(email));
    }
    setNonce((n) => n + 1);
  }, [email]);

  useEffect(() => {
    if (!looksLikeAddress(email)) {
      setState("idle");
      setDomain(undefined);
      return;
    }
    const target = domainOf(email);
    setDomain(target);

    const cached = cache.current.get(target);
    if (cached) {
      setState(stateFor(cached));
      return;
    }

    // Debounced, so a typed-out address is one request rather than one per keystroke.
    setState("checking");
    let live = true;
    const timer = setTimeout(async () => {
      try {
        const result = await checkEmailDomain(emailServiceUrl, target);
        cache.current.set(target, result);
        if (live) setState(stateFor(result));
      } catch (err) {
        console.warn("Domain check failed", err);
        // Not cached: a transient outage should not stick to the domain for the session.
        if (live) setState("error");
      }
    }, 500);

    return () => {
      // The address moved on before the answer landed; drop it rather than paint a stale verdict.
      live = false;
      clearTimeout(timer);
    };
  }, [email, nonce]);

  return {
    state,
    domain,
    // Only "eligible" and a failed check let a seal through. "checking" blocks too, so a fast typist
    // cannot beat the request to the Seal button.
    blocking:
      state === "unsupported" ||
      state === "needs_registration" ||
      state === "unverified" ||
      state === "checking",
    recheck,
  };
}
