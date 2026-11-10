import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "react-qr-code";
import { ZKPassport } from "@zkpassport/sdk";
import { C, MONO, SANS, hintStyle, labelStyle } from "../constants/theme";
import type { PassportIdentity, PassportVerifierParameters } from "../nh/zkpassportcollection";
import { normalizeBirthdate } from "../nh/zkpassportcollection";

/**
 * Scope and devMode, in one place.
 *
 * They must agree between `request()` and `getSolidityVerifierParameters()`, or the service config
 * baked into the returned parameters describes a different request than the one that was proven.
 * Splitting them across two call sites is how that drifts.
 */
export const ZKPASSPORT_REQUEST = { scope: "nihilium-vault", devMode: false } as const;

type StepState = "starting" | "waiting" | "generating" | "verifying" | "done" | "rejected" | "error";

interface ZKPassportStepProps {
  /** The identity to prove, plus the value custom_data must be bound to for this recovery. */
  request: PassportIdentity & { customData: string };
  onProof: (proof: PassportVerifierParameters) => Promise<void>;
}

/** The QR/deep-link split, without pulling in a UI framework for one media query. */
function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== "undefined" && window.matchMedia("(max-width: 720px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 720px)");
    const listener = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    query.addEventListener("change", listener);
    return () => query.removeEventListener("change", listener);
  }, []);
  return isMobile;
}

/**
 * Drives one ZKPassport request: builds the query, shows it, and hands the resulting proof back.
 *
 * Self-starting and self-contained, so it drops into either flow. The proof is verified against the
 * committed identity by the caller before the ceremony accepts it — a mismatch has to be a sentence
 * the user can act on, not an opaque failure several processor round-trips later.
 */
export function ZKPassportStep({ request, onProof }: ZKPassportStepProps) {
  const [state, setState] = useState<StepState>("starting");
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [slow, setSlow] = useState(false);
  const zkPassport = useRef<ZKPassport | null>(null);
  const isMobile = useIsMobile();

  const start = useCallback(async () => {
    setState("starting");
    setError("");
    setSlow(false);
    try {
      zkPassport.current ??= new ZKPassport(window.location.hostname);

      const query = await zkPassport.current.request({
        name: "Nihilium Vault",
        logo: `${window.location.origin}/logo.webp`,
        purpose: "Prove the identity this vault was sealed for",
        scope: ZKPASSPORT_REQUEST.scope,
        mode: "compressed-evm",
        devMode: ZKPASSPORT_REQUEST.devMode,
      });

      // Call order is load-bearing: parameter-commitment slots follow request order, and the module
      // reads the claim and the name from fixed slots. Both disclosures are required -- the name
      // commitment covers the whole MRZ name field, surname and given name together.
      query.eq("birthdate", normalizeBirthdate(request.birthdate));
      query.disclose("firstname");
      query.disclose("lastname");
      query.bind("custom_data", request.customData);
      query.facematch("regular");

      const {
        url: requestUrl, onRequestReceived, onGeneratingProof, onProofGenerated, onReject, onError,
      } = query.done();

      setUrl(requestUrl);
      setState("waiting");

      onRequestReceived(() => setState("generating"));
      onGeneratingProof(() => setState("generating"));
      onReject(() => setState("rejected"));
      onError((e: unknown) => {
        setError(e instanceof Error ? e.message : String(e));
        setState("error");
      });

      onProofGenerated(async (proof: unknown) => {
        setState("verifying");
        try {
          const params = zkPassport.current!.getSolidityVerifierParameters({
            proof: proof as never,
            scope: ZKPASSPORT_REQUEST.scope,
            devMode: ZKPASSPORT_REQUEST.devMode,
          });
          await onProof(params as PassportVerifierParameters);
          setState("done");
        } catch (e) {
          setError(e instanceof Error ? e.message : String(e));
          setState("error");
        }
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setState("error");
    }
  }, [request, onProof]);

  useEffect(() => { void start(); }, [start, attempt]);

  // A request can go stale while the app is closed, and there is no signal for it. After five
  // minutes, offer a fresh one rather than leaving the user staring at a dead QR code.
  useEffect(() => {
    if (state !== "waiting") return;
    const timer = setTimeout(() => setSlow(true), 5 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [state]);

  if (state === "done") return null;

  return (
    <div style={{ marginBottom: 18 }}>
      <label style={labelStyle}>Scan with ZKPassport</label>

      {state === "waiting" && url && (
        <>
          {isMobile ? (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              style={{
                display: "block", textAlign: "center", padding: "12px 18px",
                background: C.btnPrimary, color: C.btnPrimaryText, borderRadius: 7,
                fontFamily: SANS, fontSize: 13, fontWeight: 600, textDecoration: "none",
              }}
            >
              Open the ZKPassport app
            </a>
          ) : (
            <div
              style={{
                display: "flex", justifyContent: "center", padding: 18,
                background: "#ffffff", borderRadius: 7, border: `1px solid ${C.divider}`,
              }}
            >
              <QRCode value={url} size={224} />
            </div>
          )}
          <p style={{ ...hintStyle, wordBreak: "break-all", fontFamily: MONO, marginTop: 10 }}>{url}</p>
        </>
      )}

      {(state === "starting" || state === "generating" || state === "verifying") && (
        <p style={{ ...hintStyle, marginTop: 0 }}>
          {state === "starting" && "Building the request..."}
          {state === "generating" && "Proof being generated on your phone. This takes a minute."}
          {state === "verifying" && "Checking the proof against this vault..."}
        </p>
      )}

      {state === "rejected" && (
        <p style={{ ...hintStyle, color: C.error }}>The request was declined on your phone.</p>
      )}
      {state === "error" && (
        <p style={{ ...hintStyle, color: C.error }}>{error}</p>
      )}

      {(slow || state === "rejected" || state === "error") && (
        <button
          type="button"
          onClick={() => setAttempt((n) => n + 1)}
          style={{
            marginTop: 10, padding: "8px 14px", background: C.btnGhost,
            border: `1px solid ${C.inputBorder}`, borderRadius: 7, cursor: "pointer",
            fontFamily: SANS, fontSize: 12, fontWeight: 500, color: C.text,
          }}
        >
          New proof request
        </button>
      )}
    </div>
  );
}
