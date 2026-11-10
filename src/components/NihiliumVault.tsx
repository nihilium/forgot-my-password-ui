import { useState, useEffect, useRef, useCallback } from "react";
import { PassportIdentity } from "./PassportIdentity";
import { ZKPassportStep } from "./ZKPassportStep";
import {
  detectCondition,
  getZKPassportSeal,
  identityError,
  unsealZKPassport,
  ZKPassportUnsealPhase,
  type PassportIdentity as Identity,
  type PassportVerifierParameters,
} from "../nh/zkpassportcollection";
import pkg from "../../package.json";
import {
  Eye,
  EyeOff,
  ChevronDown,
  Mail,
  FileKey,
  Copy,
  Check,
  Lock,
  Unlock,
  Upload,
  Loader2,
  Shield,
  AlertTriangle,
  X,
  Linkedin,
  Clock,
  RotateCcw,
} from "lucide-react";
import { C, SANS, MONO, globalCSS, labelStyle } from "../constants/theme";
import { NSelect } from "./NSelect";
import { NStepper } from "./NStepper";
import { StatusLine } from "./StatusLine";
import { SealProgress, type SealProgressValue } from "./SealProgress";
import { AboutModal } from "./AboutModal";
import type {
  SealStatus,
  UnsealStatus,
  UnsealMethod,
  TimelockOption,
  RevWindowOption,
} from "../types";

import { nhsdk, preload_circuits, setProverBackend } from "@nihilium/client-sdk";
import type { ProverBackendName } from "@nihilium/client-sdk";
import { unsealZKEmail, ZKEmailUnsealPhase } from "../nh/zkemailcollection";
import { getZKEmailSeal } from "../nh/zkemailcollection";
import { useEmailDomainCheck, REGISTER_EMAIL } from "../nh/useEmailDomainCheck";
import logo from "../logo.webp";

// Groth16 prover: arkworks by default, ?prover=snarkjs to compare. Set before preload_circuits()
// so the selected backend is the one warmed up. arkworks runs multi-threaded only when the page is
// cross-origin isolated (npm run dev:mt / preview:mt), otherwise single-threaded.
const PROVER: ProverBackendName =
  new URLSearchParams(window.location.search).get("prover") === "snarkjs" ? "snarkjs" : "arkworks";
setProverBackend(PROVER);
const PROVER_LABEL =
  PROVER === "arkworks" ? `arkworks · ${window.crossOriginIsolated ? "multi-thread" : "single-thread"}` : "snarkjs";

function hexId(): string {
  return (
    "0x" +
    Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("")
  );
}

// Hide the email/passport recovery-method selector (email is the default) until ZKPassport ships.
const SHOW_RECOVERY_METHOD = false;

export default function NihiliumVault() {
  const [mode, setMode] = useState<"seal" | "unseal">("seal");
  const [showValue, setShowValue] = useState(false);
  const [sealedValue, setSealedValue] = useState("");
  const [email, setEmail] = useState("");
  // Which condition a new seal is gated on. Recovery does not get a matching selector: both paths
  // start by loading a .nh file, and the file already says which condition it carries.
  const [sealMethod, setSealMethod] = useState<"email" | "passport">("email");
  const [identity, setIdentity] = useState<Identity>({ birthdate: "", firstname: "", lastname: "" });
  // Set once a passport recovery knows what the proof must bind to, which puts the QR code on screen.
  const [passportRequest, setPassportRequest] = useState<
    { request: Identity & { customData: string }; submit: (p: PassportVerifierParameters) => Promise<void> } | null
  >(null);
  const [pipelineOpen, setPipelineOpen] = useState(false);
  const [timelock, setTimelock] = useState<TimelockOption>("none");
  const [revWindow, setRevWindow] = useState<RevWindowOption>("none");
  const [threshold, setThreshold] = useState(2);
  const [sealStatus, setSealStatus] = useState<SealStatus>("idle");
  const [sealMsg, setSealMsg] = useState("");
  const [sealProgress, setSealProgress] = useState<SealProgressValue | null>(null);

  const [unsealMethod, setUnsealMethod] = useState<UnsealMethod>("email");
  const [unsealEmail, setUnsealEmail] = useState("");
  const [unsealStatus, setUnsealStatus] = useState<UnsealStatus>("idle");
  const [unsealMsg, setUnsealMsg] = useState("");
  const [recoveredValue, setRecoveredValue] = useState("");
  const [showRecovered, setShowRecovered] = useState(false);
  const [copied, setCopied] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [shardFile, setShardFile] = useState<File | null>(null);

  const fileRef = useRef<HTMLInputElement>(null);
  const pipelineRef = useRef<HTMLDivElement>(null);
  const [pipelineHeight, setPipelineHeight] = useState(0);
  const [sealingPackage, setSealingPackage] = useState<nhsdk.types.NihiliumSeal | null>(null);
  const [emailFocus, setEmailFocus] = useState(false);
  const [valueFocus, setValueFocus] = useState(false);
  const [unsealEmailFocus, setUnsealEmailFocus] = useState(false);
  const [showAboutModal, setShowAboutModal] = useState(false);
  const [hasStoredPackage, setHasStoredPackage] = useState(false);
  const [circuitsReady, setCircuitsReady] = useState(false);
  const [circuitsLoadError, setCircuitsLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    preload_circuits()
      .then(() => {
        if (!cancelled) setCircuitsReady(true);
      })
      .catch((e) => {
        if (!cancelled) setCircuitsLoadError(e?.message ?? "Failed to load proving keys");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (pipelineRef.current) {
      setPipelineHeight(pipelineOpen ? pipelineRef.current.scrollHeight : 0);
    }
  }, [pipelineOpen, timelock, revWindow, threshold]);

  const checkStoredPackage = useCallback(() => {
    try {
      const stored = sessionStorage.getItem("nihilium_last_sealed_package");
      if (stored) {
        // Validate that it's valid JSON
        JSON.parse(stored);
        setHasStoredPackage(true);
      } else {
        setHasStoredPackage(false);
      }
    } catch (error) {
      // Invalid or corrupted data, clear it
      sessionStorage.removeItem("nihilium_last_sealed_package");
      setHasStoredPackage(false);
    }
  }, []);

  useEffect(() => {
    // Check for stored package when in unseal mode and no file is loaded
    if (mode === "unseal" && !shardFile && !recoveredValue) {
      checkStoredPackage();
    } else {
      setHasStoredPackage(false);
    }
  }, [mode, shardFile, recoveredValue, checkStoredPackage]);

  // Whether this address can be recovered at all. Checked here, before sealing, because it is the only
  // moment it helps: a seal against an unprovable domain is a vault nobody can ever open.
  const domainCheck = useEmailDomainCheck(email);

  // One expression, used by both `disabled` and the button styling — they were duplicated verbatim and
  // could drift into a button that looks enabled but does nothing.
  // A passport seal needs a complete identity instead of a recoverable address; the date is checked
  // here rather than at seal time, because an unusable one is only discovered at recovery otherwise.
  const passportProblem = sealMethod === "passport" ? identityError(identity) : null;

  const sealDisabled =
    !circuitsReady ||
    !!circuitsLoadError ||
    !sealedValue.trim() ||
    (sealMethod === "email" ? !email.trim() || domainCheck.blocking : !!passportProblem) ||
    sealStatus === "sealing";

  const handleSeal = async () => {
    if (sealDisabled) return;
    setSealStatus("sealing");
    setSealMsg("Generating seal")
    setSealProgress({ message: "Preparing...", completed: 0, total: threshold * 2 + 2 });
    const sealArgs = {
      threshold,
      // Sealing is one ZK proof per processor; the bar is the only sign it is still moving.
      onSealProgress: (event) =>
        setSealProgress((prev) => ({
          message: prev?.message ?? "Sealing...",
          completed: event.completed,
          total: event.total,
        })),
      onProgress: (message: string) =>
        setSealProgress((prev) => (prev ? { ...prev, message } : prev)),
    };
    const sealingPackage = sealMethod === "passport"
      ? await getZKPassportSeal(identity, sealedValue, sealArgs)
      : await getZKEmailSeal(email, sealedValue, sealArgs);
    setSealProgress(null);
    setSealStatus("sealed");
    console.log("sealingPackage", sealingPackage);
    setSealingPackage(sealingPackage);
    setSealMsg(`Secret Sealed and downloaded.`);
    
    // Download the sealed package as 'seal.nh'
    const packageJson = JSON.stringify(sealingPackage, null, 2);
    const blob = new Blob([packageJson], { type: 'application/octet-stream'  });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'nihilium-seal.nh';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    
    // Clear any existing stored package and store the new one
    try {
      sessionStorage.removeItem("nihilium_last_sealed_package");
      sessionStorage.setItem("nihilium_last_sealed_package", packageJson);
    } catch (error) {
      // Handle sessionStorage errors (e.g., private browsing)
      console.warn("Could not store package in sessionStorage:", error);
    }
    
    // Reset sealing package to null
    setSealingPackage(null);
    
    // Clear text boxes
    setSealMsg(`Secret Sealed and downloaded.`);
    setSealedValue("");
    setEmail("");
    setIdentity({ birthdate: "", firstname: "", lastname: "" });
  };

  // const handleUnsealEmail = async() => {
  //   if (!unsealEmail.trim()) return;
  //   setUnsealStatus("sending");
  //   const unsealedValue = await unsealZKEmail(sealingPackage, (newMessage: string) => {
  //     setSealMsg(newMessage);
  //   });
  //   setRecoveredValue("");
  //   setTimeout(() => {
  //     setUnsealStatus("awaiting");
  //     setUnsealMsg("Awaiting ZKEmail proof — reply to verify ownership");
  //     setTimeout(() => {
  //       setUnsealStatus("unsealed");
  //       setUnsealMsg("Unsealed successfully");
  //       setRecoveredValue("my-super-secret-password-123");
  //     }, 2500);
  //   }, 1500);
  // };

  /**
   * Recover from the loaded .nh file.
   *
   * Which condition it is gated on is read off the seal rather than asked of the user: both paths
   * start by loading a file, and the file already knows. An older email seal keeps working untouched.
   */
  const handleUnsealShard = async () => {
    if (!sealingPackage) return;
    const condition = detectCondition(sealingPackage);

    // A passport seal carries no identity, so it has to be re-entered before anything can start.
    if (condition === "zkpassport") {
      const problem = identityError(identity);
      if (problem) {
        setUnsealStatus("failed");
        setUnsealMsg(problem);
        return;
      }
    }

    setUnsealStatus("validating");
    setUnsealMsg("Validating recovery shard...");
    setRecoveredValue("");
    try {
      const result = condition === "zkpassport"
        ? await unsealZKPassport(
            sealingPackage,
            identity,
            (request, submit) => setPassportRequest({ request, submit }),
            (message: string) => setUnsealMsg(message),
            (phase) => {
              if (phase === ZKPassportUnsealPhase.AwaitingPassportProof) {
                setUnsealStatus("awaiting");
                setUnsealMsg("Scan your passport to continue");
              }
              if (phase === ZKPassportUnsealPhase.Unsealing) setUnsealStatus("validating");
            },
          )
        : await unsealZKEmail(
            sealingPackage,
            (newMessage: string) => setUnsealMsg(newMessage),
            // The phase is the stable signal to drive UI from; the progress text may be reworded.
            (phase) => {
              if (phase === ZKEmailUnsealPhase.AwaitingEmailReply) {
                setUnsealStatus("required_action");
              }
            },
          );
      setPassportRequest(null);
      setUnsealStatus("unsealed");
      setUnsealMsg("Unsealed successfully");
      setRecoveredValue(result);
    } catch (error) {
      console.error("Error unsealing:", error);
      setPassportRequest(null);
      setUnsealStatus("failed");
      // The identity mismatch is the one failure the user can actually act on, so it is shown as
      // written rather than flattened into "failed to unseal".
      setUnsealMsg(error instanceof Error ? error.message : "Failed to unseal package");
    }
  };

  const handleDrop = useCallback(async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file && file.name.toLowerCase().endsWith('.nh')) {
      setShardFile(file);
      await loadSealingPackage(file);
    }
  }, []);

  const loadSealingPackage = async (file: File) => {
    try {
      const text = await file.text();
      const packageData = JSON.parse(text) as nhsdk.types.NihiliumSeal;
      setSealingPackage(packageData);
      setUnsealStatus("idle");
      setUnsealMsg("");
    } catch (error) {
      console.error("Error loading sealing package:", error);
      setUnsealStatus("failed");
      setUnsealMsg("Failed to load package file");
    }
  };

  const loadStoredPackage = () => {
    try {
      const stored = sessionStorage.getItem("nihilium_last_sealed_package");
      if (!stored) {
        setHasStoredPackage(false);
        return;
      }
      const packageData = JSON.parse(stored) as nhsdk.types.NihiliumSeal;
      setSealingPackage(packageData);
      setUnsealStatus("idle");
      setUnsealMsg("");
      setHasStoredPackage(false);
      // Remove from sessionStorage after loading
      sessionStorage.removeItem("nihilium_last_sealed_package");
    } catch (error) {
      console.error("Error loading stored package:", error);
      setUnsealStatus("failed");
      setUnsealMsg("Failed to load stored package");
      // Clear corrupted data
      sessionStorage.removeItem("nihilium_last_sealed_package");
      setHasStoredPackage(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard?.writeText(recoveredValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleUnsealAnother = () => {
    setPassportRequest(null);
    setRecoveredValue("");
    setShardFile(null);
    setSealingPackage(null);
    setUnsealStatus("idle");
    setUnsealMsg("");
  };

  const handleClearCachedSeal = () => {
    setSealingPackage(null);
    setUnsealStatus("idle");
    setUnsealMsg("");
    // Re-check for stored package
    checkStoredPackage();
  };

  const inputBase = (focused: boolean): React.CSSProperties => ({
    width: "100%",
    background: C.inputBg,
    border: `1px solid ${focused ? C.inputFocusBorder : C.inputBorder}`,
    borderRadius: 7,
    padding: "12px 16px",
    color: C.text,
    fontFamily: SANS,
    fontSize: 14,
    fontWeight: 500,
    outline: "none",
    transition: "all 0.2s",
    boxShadow: focused ? `0 0 0 3px ${C.inputFocusShadow}` : "none",
  });

  /** The verdict panel under the recovery-email field; colour carries the severity. */
  const domainNoticeStyle = (color: string, background: string): React.CSSProperties => ({
    display: "flex",
    alignItems: "flex-start",
    gap: 7,
    marginTop: 8,
    padding: "9px 11px",
    borderRadius: 7,
    background,
    border: `1px solid ${color}22`,
    fontFamily: SANS,
    fontSize: 12,
    lineHeight: 1.5,
    color,
  });

  const btnPrimary = (disabled: boolean): React.CSSProperties => ({
    width: "100%",
    padding: "13px 24px",
    background: disabled ? "rgba(45,52,54,0.25)" : C.btnPrimary,
    color: disabled ? "rgba(255,255,255,0.6)" : C.btnPrimaryText,
    border: "none",
    borderRadius: 7,
    fontFamily: SANS,
    fontSize: 14,
    fontWeight: 600,
    cursor: disabled ? "not-allowed" : "pointer",
    transition: "all 0.2s",
    letterSpacing: "0.01em",
  });

  const isProcessing = (s: UnsealStatus) =>
    s !== "idle" && s !== "unsealed" && s !== "failed";

  return (
    <div
      style={{
        minHeight: "100vh",
        background: C.bg,
        color: C.text,
        fontFamily: SANS,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        padding: "0 16px",
      }}
    >
      <style>{globalCSS}</style>

      {/* Header */}
      <header style={{ padding: "40px 0 0", textAlign: "center" }}>
        <img
          src={logo}
          alt="Nihilium"
          style={{
            width: 128,
            height: 128,
            margin: "0 auto 12px",
            display: "block",
          }}
        />
        <span
          style={{
            fontFamily: SANS,
            fontSize: 12,
            color: C.textMuted,
            letterSpacing: "0.12em",
            fontWeight: 500,
          }}
        >
          Decentralized 'forgot my password'
        </span>
      </header>

      {/* Main card */}
      <main style={{ width: "100%", maxWidth: 460, margin: "28px auto 0" }}>
        <div
          style={{
            background: C.card,
            border: `1px solid ${C.cardBorder}`,
            borderRadius: 10,
            backdropFilter: "blur(8px)",
            boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
          }}
        >
          {/* Tabs */}
          <div style={{ display: "flex", borderBottom: `1px solid ${C.divider}` }}>
            {(["seal", "unseal"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setMode(tab);
                  setSealStatus("idle");
                  setUnsealStatus("idle");
                  setRecoveredValue("");
                  setSealingPackage(null);
                  setShardFile(null);
                }}
                style={{
                  flex: 1,
                  padding: "15px 0",
                  background: "transparent",
                  border: "none",
                  color: mode === tab ? C.text : C.textMuted,
                  fontFamily: SANS,
                  fontSize: 13,
                  fontWeight: mode === tab ? 600 : 500,
                  textTransform: "uppercase",
                  letterSpacing: "0.1em",
                  cursor: "pointer",
                  transition: "all 0.2s",
                  borderBottom: mode === tab ? `2px solid ${C.text}` : "2px solid transparent",
                  marginBottom: -1,
                }}
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {tab === "seal" ? <Lock size={13} /> : <Unlock size={13} />}
                  {tab}
                </span>
              </button>
            ))}
          </div>

          <div style={{ padding: "24px" }}>
            {/* ──── SEAL MODE ──── */}
            {mode === "seal" && (
              <>
                {/* Sealed Value */}
                <div style={{ marginBottom: 20 }}>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      marginBottom: 7,
                    }}
                  >
                    <label style={labelStyle}>Sealed Value</label>
                    <button
                      onClick={() => setShowValue(!showValue)}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: C.textMuted,
                        cursor: "pointer",
                        display: "flex",
                        alignItems: "center",
                        gap: 4,
                        fontFamily: MONO,
                        fontSize: 10,
                        fontWeight: 500,
                      }}
                    >
                      {showValue ? <EyeOff size={12} /> : <Eye size={12} />}
                      {showValue ? "hide" : "show"}
                    </button>
                  </div>
                  <textarea
                    value={sealedValue}
                    onChange={(e) => setSealedValue(e.target.value)}
                    onFocus={() => setValueFocus(true)}
                    onBlur={() => setValueFocus(false)}
                    placeholder="Enter the value to seal..."
                    rows={3}
                    style={{
                      ...inputBase(valueFocus),
                      resize: "vertical",
                      minHeight: 80,
                      WebkitTextSecurity: showValue ? "none" : "disc",
                    } as React.CSSProperties}
                  />
                </div>

                {/* Recovery method selector hidden while ZKPassport support is in progress; flip to show it. */}
                {SHOW_RECOVERY_METHOD && (
                <NSelect
                  label="Recovery method"
                  value={sealMethod}
                  onChange={(v) => setSealMethod(v as "email" | "passport")}
                  options={[
                    { value: "email", label: "Email address" },
                    { value: "passport", label: "Passport (date of birth and name)" },
                  ]}
                  hint={
                    sealMethod === "passport"
                      ? "A passport never expires as a recovery route, but commits to who you are."
                      : "An address you control, proven by replying to a recovery email."
                  }
                  disabled={sealStatus === "sealing"}
                />
                )}

                {sealMethod === "passport" && (
                  <PassportIdentity
                    mode="seal"
                    value={identity}
                    onChange={setIdentity}
                    disabled={sealStatus === "sealing"}
                  />
                )}

                {/* Email */}
                {sealMethod === "email" && (
                <div style={{ marginBottom: 20 }}>
                  <label style={labelStyle}>Recovery Email</label>
                  <div style={{ position: "relative" }}>
                    <Mail
                      size={14}
                      style={{
                        position: "absolute",
                        left: 14,
                        top: "50%",
                        transform: "translateY(-50%)",
                        color: C.textDim,
                      }}
                    />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      onFocus={() => setEmailFocus(true)}
                      onBlur={() => setEmailFocus(false)}
                      placeholder="you@example.com"
                      style={{ ...inputBase(emailFocus), paddingLeft: 38, paddingRight: 38 }}
                    />
                    {/* Recoverability verdict, in the field itself so it reads as part of the address. */}
                    <span
                      style={{
                        position: "absolute",
                        right: 14,
                        top: "50%",
                        transform: "translateY(-50%)",
                        display: "flex",
                        alignItems: "center",
                      }}
                    >
                      {domainCheck.state === "checking" ? (
                        <Loader2
                          size={14}
                          style={{ animation: "spin 1s linear infinite", color: C.textDim }}
                        />
                      ) : domainCheck.state === "eligible" ? (
                        <Check size={15} style={{ color: C.success }} />
                      ) : domainCheck.state === "unsupported" ? (
                        <X size={15} style={{ color: C.error }} />
                      ) : domainCheck.state === "needs_registration" ||
                        domainCheck.state === "unverified" ? (
                        <AlertTriangle size={14} style={{ color: C.warning }} />
                      ) : null}
                    </span>
                  </div>

                  {domainCheck.state === "unsupported" && (
                    <div style={domainNoticeStyle(C.error, C.errorBg)}>
                      <X size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>
                        <strong style={{ fontWeight: 600 }}>{domainCheck.domain}</strong> is not
                        eligible for recovery — Nihilium cannot prove emails from this domain, so a
                        seal made against it could never be opened.
                      </span>
                    </div>
                  )}

                  {domainCheck.state === "needs_registration" && (
                    <div style={domainNoticeStyle(C.warning, C.warningBg)}>
                      <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>
                        <strong style={{ fontWeight: 600 }}>{domainCheck.domain}</strong> is not
                        registered yet. Send any email from this address to{" "}
                        <a
                          href={`mailto:${REGISTER_EMAIL}`}
                          style={{ color: C.warning, fontWeight: 600 }}
                        >
                          {REGISTER_EMAIL}
                        </a>{" "}
                        so its DKIM key can be recorded, then{" "}
                        <button
                          onClick={domainCheck.recheck}
                          style={{
                            background: "none",
                            border: "none",
                            padding: 0,
                            font: "inherit",
                            color: C.warning,
                            fontWeight: 600,
                            textDecoration: "underline",
                            cursor: "pointer",
                          }}
                        >
                          check again
                        </button>
                        .
                      </span>
                    </div>
                  )}

                  {domainCheck.state === "unverified" && (
                    // All flags false: the registry found no DKIM record. Not a refusal, but recovery
                    // would be a guess, so it is not offered as if it were safe.
                    <div style={domainNoticeStyle(C.warning, C.warningBg)}>
                      <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>
                        No DKIM record found for{" "}
                        <strong style={{ fontWeight: 600 }}>{domainCheck.domain}</strong>, so recovery
                        cannot be guaranteed. Send any email from this address to{" "}
                        <a
                          href={`mailto:${REGISTER_EMAIL}`}
                          style={{ color: C.warning, fontWeight: 600 }}
                        >
                          {REGISTER_EMAIL}
                        </a>{" "}
                        and{" "}
                        <button
                          onClick={domainCheck.recheck}
                          style={{
                            background: "none",
                            border: "none",
                            padding: 0,
                            font: "inherit",
                            color: C.warning,
                            fontWeight: 600,
                            textDecoration: "underline",
                            cursor: "pointer",
                          }}
                        >
                          check again
                        </button>
                        , or use an email address at another domain.
                      </span>
                    </div>
                  )}

                  {domainCheck.state === "error" && (
                    // Deliberately not blocking: an unreachable registry is not evidence that the
                    // domain is ineligible, and refusing to seal on it would make an outage fatal.
                    <div style={domainNoticeStyle(C.textMuted, "rgba(45,52,54,0.04)")}>
                      <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: 1 }} />
                      <span>
                        Could not check whether {domainCheck.domain} is recoverable. You can still
                        seal, but the address has not been verified.
                      </span>
                    </div>
                  )}
                </div>
                )}

                {/* Condition Pipeline */}
                <div style={{ marginBottom: 22 }}>
                  <button
                    onClick={() => setPipelineOpen(!pipelineOpen)}
                    style={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      padding: "11px 14px",
                      background: "rgba(255,255,255,0.3)",
                      border: `1px solid ${C.inputBorder}`,
                      borderRadius: pipelineOpen ? "7px 7px 0 0" : 7,
                      color: C.textMid,
                      fontFamily: MONO,
                      fontSize: 11,
                      fontWeight: 500,
                      textTransform: "uppercase",
                      letterSpacing: "0.08em",
                      cursor: "pointer",
                      transition: "all 0.2s",
                      
                    }}
                  >
                    <span style={{ display: "flex", alignItems: "center", gap: 7 }}>
                      <Shield size={12} /> Condition Pipeline
                    </span>
                    <ChevronDown
                      size={14}
                      style={{
                        transition: "transform 0.3s ease",
                        transform: pipelineOpen ? "rotate(180deg)" : "rotate(0)",
                      }}
                    />
                  </button>
                  <div
                    style={{
                      overflow: "hidden",
                      transition: "max-height 0.35s ease, opacity 0.3s ease",
                      maxHeight: pipelineHeight,
                      opacity: pipelineOpen ? 1 : 0,
                    }}
                  >
                    <div
                      ref={pipelineRef}
                      style={{
                        padding: "18px 14px 6px",
                        background: "rgba(255,255,255,0.25)",
                        borderLeft: `1px solid ${C.inputBorder}`,
                        borderRight: `1px solid ${C.inputBorder}`,
                        borderBottom: `1px solid ${C.inputBorder}`,
                        borderRadius: "0 0 7px 7px",
                      }}
                    >
                      <div
                        style={{
                          background: "rgba(255, 197, 66, 0.10)",
                          color: "#886400",
                          fontFamily: SANS,
                          fontSize: 13,
                          padding: "9px 13px",
                          borderRadius: 6,
                          border: "1px solid #ffe9b5",
                          marginBottom: 16,
                          display: "flex",
                          alignItems: "center",
                          gap: 8
                        }}
                      >
                        <span
                          style={{
                            fontWeight: 700,
                            marginRight: 4
                          }}
                        >
                          INFO:
                        </span>
                        Future updates will allow more configuration
                      </div>
                      <NSelect
                        label="Timelock"
                        value={timelock}
                        onChange={(v) => setTimelock(v as TimelockOption)}
                        disabled={true}
                        options={[
                          { value: "none", label: "None" },
                          { value: "24h", label: "24 hours" },
                          { value: "7d", label: "7 days" },
                          { value: "30d", label: "30 days" },
                        ]}
                        hint="Minimum delay before unsealing becomes possible"
                      />
                      <NSelect
                        label="Revocation Window"
                        value={revWindow}
                        onChange={(v) => setRevWindow(v as RevWindowOption)}
                        options={[
                          { value: "none", label: "None" },
                          { value: "1h", label: "1 hour" },
                          { value: "24h", label: "24 hours" },
                          { value: "7d", label: "7 days" },
                        ]}
                        disabled={true}
                        hint="Time window to cancel an unseal request after initiation"
                      />
                      <NStepper
                        label="Processor Threshold"
                        value={threshold}
                        onChange={setThreshold}
                        min={1}
                        max={5}
                        hint="Number of independent processors required to unseal"
                      />
                    </div>
                  </div>
                </div>

                {/* Seal Button */}
                <button
                  onClick={handleSeal}
                  disabled={sealDisabled}
                  style={btnPrimary(sealDisabled)}
                >
                  {sealStatus === "sealing" ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />{" "}
                      Sealing...
                    </span>
                  ) : !circuitsReady && !circuitsLoadError && email.trim() ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />{" "}
                      Loading proving keys...
                    </span>
                  ) : (
                    "Seal"
                  )}
                </button>

                {circuitsLoadError && (
                  <p
                    style={{
                      marginTop: 10,
                      fontFamily: SANS,
                      fontSize: 12,
                      color: C.error,
                      lineHeight: 1.5,
                    }}
                  >
                    {circuitsLoadError}
                  </p>
                )}

                <p
                  data-testid="prover-info"
                  style={{ marginTop: 8, fontFamily: MONO, fontSize: 11, color: C.textMuted }}
                >
                  prover: {PROVER_LABEL}
                  {circuitsReady ? " · ready" : circuitsLoadError ? " · failed" : " · loading"}
                </p>

                {sealStatus === "sealed" && (
                  <div
                    style={{
                      marginTop: 14,
                      marginBottom: 4,
                      padding: "10px 12px",
                      borderRadius: 7,
                      border: `1px solid ${C.inputBorder}`,
                      background: "rgba(255,255,255,0.35)",
                      fontFamily: SANS,
                      fontSize: 12,
                      color: C.textMid,
                      textAlign: "left",
                    }}
                  >
                    <strong style={{ fontWeight: 600, color: C.text }}>Next step:</strong>{" "}
                    Keep the downloaded <code>nihilium-seal.nh</code> file safe — you can use it
                    later in the <span style={{ fontWeight: 600 }}>Unseal</span> tab to recover
                    your secret.
                  </div>
                )}

                <SealProgress value={sealProgress} />

                {/* The progress bar carries the detail while sealing; this is the before/after line. */}
                {!sealProgress && <StatusLine status={sealStatus} message={sealMsg} />}

                <div
                  style={{
                    marginTop: 22,
                    textAlign: "center",
                    padding: "0 4px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <p
                    style={{
                      fontFamily: SANS,
                      fontSize: 11,
                      color: C.textDim,
                      lineHeight: 1.7,
                      margin: 0,
                    }}
                  >
                    Your sealed value never exists in plaintext. Recovery requires satisfying the
                    conditions above.
                  </p>
                  <button
                    onClick={() => setShowAboutModal(true)}
                    style={{
                      background: "transparent",
                      border: "none",
                      color: C.textMid,
                      fontFamily: SANS,
                      fontSize: 11,
                      cursor: "pointer",
                      textDecoration: "none",
                      borderBottom: `1px solid ${C.divider}`,
                      padding: 0,
                      lineHeight: 1.7,
                    }}
                  >
                    About this app
                  </button>
                </div>
              </>
            )}

            {/* ──── UNSEAL MODE ──── */}
            {mode === "unseal" && (
              <>
                {!recoveredValue ? (
                  <>
                    {hasStoredPackage && !shardFile && (
                      <div
                        style={{
                          marginBottom: 12,
                          textAlign: "center",
                        }}
                      >
                        <button
                          onClick={loadStoredPackage}
                          style={{
                            background: "transparent",
                            border: "none",
                            color: C.textMid,
                            fontFamily: SANS,
                            fontSize: 11,
                            cursor: "pointer",
                            textDecoration: "none",
                            borderBottom: `1px solid ${C.divider}`,
                            padding: 0,
                            lineHeight: 1.7,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.color = C.text;
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.color = C.textMid;
                          }}
                        >
                          <Clock size={12} />
                          Use just generated seal
                        </button>
                      </div>
                    )}
                    {sealingPackage && !shardFile ? (
                      <div
                        style={{
                          border: `1px solid ${C.inputBorder}`,
                          borderRadius: 7,
                          padding: "20px 16px",
                          textAlign: "center",
                          marginBottom: 16,
                          background: "rgba(255,255,255,0.2)",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          gap: 12,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <Clock size={18} style={{ color: C.textMid }} />
                          <span
                            style={{
                              fontFamily: SANS,
                              fontSize: 13,
                              color: C.text,
                              fontWeight: 500,
                            }}
                          >
                            Using cached seal
                          </span>
                        </div>
                        <button
                          onClick={handleClearCachedSeal}
                          style={{
                            background: "transparent",
                            border: "none",
                            color: C.textMid,
                            fontFamily: SANS,
                            fontSize: 11,
                            cursor: "pointer",
                            textDecoration: "none",
                            borderBottom: `1px solid ${C.divider}`,
                            padding: 0,
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 4,
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.color = C.text;
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.color = C.textMid;
                          }}
                        >
                          <RotateCcw size={12} />
                          Use file instead
                        </button>
                      </div>
                    ) : (
                      <div
                        onDragOver={(e) => {
                          e.preventDefault();
                          setDragOver(true);
                        }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={handleDrop}
                        onClick={() => fileRef.current?.click()}
                        style={{
                          border: `2px dashed ${dragOver ? C.text : C.inputBorder}`,
                          borderRadius: 7,
                          padding: "32px 16px",
                          textAlign: "center",
                          cursor: "pointer",
                          transition: "all 0.2s",
                          marginBottom: 16,
                          background: dragOver ? "rgba(255,255,255,0.4)" : "rgba(255,255,255,0.15)",
                        }}
                      >
                        <input
                          ref={fileRef}
                          type="file"
                          accept=".nh"
                          style={{ display: "none" }}
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            if (file && file.name.toLowerCase().endsWith('.nh')) {
                              setShardFile(file);
                              await loadSealingPackage(file);
                            }
                          }}
                        />
                        {shardFile ? (
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <FileKey size={24} style={{ color: C.text }} />
                            <span
                              style={{
                                fontFamily: MONO,
                                fontSize: 12,
                                color: C.text,
                                fontWeight: 500,
                              }}
                            >
                              {shardFile.name}
                            </span>
                            <span style={{ fontFamily: MONO, fontSize: 10, color: C.textMuted }}>
                              {(shardFile.size / 1024).toFixed(1)} KB
                            </span>
                          </div>
                        ) : (
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              alignItems: "center",
                              gap: 8,
                            }}
                          >
                            <Upload size={22} style={{ color: C.textMuted }} />
                            <span
                              style={{
                                fontFamily: SANS,
                                fontSize: 12,
                                color: C.textMid,
                                fontWeight: 500,
                              }}
                            >
                              Drop .nh file
                            </span>
                            <span style={{ fontFamily: SANS, fontSize: 11, color: C.textDim }}>
                              or click to browse
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                    {sealingPackage?.shared_proving_hints?.email && (
                      <div
                        style={{
                          marginBottom: 16,
                          padding: "12px 16px",
                          background: "rgba(255,255,255,0.2)",
                          border: `1px solid ${C.inputBorder}`,
                          borderRadius: 7,
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <Mail size={14} style={{ color: C.textMid, flexShrink: 0 }} />
                        <span
                          style={{
                            fontFamily: SANS,
                            fontSize: 13,
                            color: C.text,
                            fontWeight: 500,
                          }}
                        >
                          {sealingPackage.shared_proving_hints.email}
                        </span>
                      </div>
                    )}
                    {!sealingPackage && (
                      <p
                        style={{
                          fontFamily: SANS,
                          fontSize: 12,
                          color: C.textMuted,
                          marginBottom: 18,
                          lineHeight: 1.6,
                        }}
                      >
                        Drop your recovery file. Generated when the package was originally sealed.
                      </p>
                    )}
                    {/*
                      A passport seal carries no identity, so recovery asks for it again. The same
                      fieldset as sealing, because it is the same thing being asked for -- and asking
                      here is what lets a typo fail locally, against the commitment, instead of after
                      the user has already scanned.
                    */}
                    {sealingPackage && detectCondition(sealingPackage) === "zkpassport" && (
                      <PassportIdentity
                        mode="recover"
                        value={identity}
                        onChange={setIdentity}
                        disabled={isProcessing(unsealStatus)}
                      />
                    )}

                    {passportRequest && (
                      <ZKPassportStep
                        request={passportRequest.request}
                        onProof={passportRequest.submit}
                      />
                    )}

                    <button
                      onClick={handleUnsealShard}
                      disabled={!sealingPackage || isProcessing(unsealStatus) || !!passportRequest}
                      style={btnPrimary(!sealingPackage || isProcessing(unsealStatus) || !!passportRequest)}
                    >
                      {unsealStatus === "validating" ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />{" "}
                          Validating...
                        </span>
                      ) : (
                        "Unseal Secret"
                      )}
                    </button>

                    {unsealStatus === "required_action" && (
                      <div
                        style={{
                          marginTop: 14,
                          marginBottom: 4,
                          padding: "10px 12px",
                          borderRadius: 7,
                          border: "1px solid rgba(255,197,66,0.6)",
                          background: "rgba(255,197,66,0.18)",
                          fontFamily: SANS,
                          fontSize: 12,
                          color: "#5f4300",
                          textAlign: "left",
                        }}
                      >
                        <strong style={{ fontWeight: 700 }}>Action required:</strong>{" "}
                        Reply to the recovery email from Nihilium to continue unsealing.
                      </div>
                    )}

                    <StatusLine status={unsealStatus} message={unsealMsg} />
                  </>
                ) : (
                  <button
                    onClick={handleUnsealAnother}
                    style={btnPrimary(false)}
                  >
                    Unseal another secret
                  </button>
                )}

                {/* Recovered value */}
                {recoveredValue && unsealStatus === "unsealed" && (
                  <div
                    style={{
                      marginTop: 20,
                      padding: "14px 16px",
                      background: "rgba(255,255,255,0.45)",
                      border: `1px solid ${C.inputFocusBorder}`,
                      borderRadius: 7,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 8,
                      }}
                    >
                      <label style={{ ...labelStyle, marginBottom: 0, color: C.text }}>
                        Recovered Value
                      </label>
                      <div style={{ display: "flex", gap: 10 }}>
                        <button
                          onClick={() => setShowRecovered(!showRecovered)}
                          style={{
                            background: "transparent",
                            border: "none",
                            color: C.textMuted,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 3,
                            fontFamily: MONO,
                            fontSize: 10,
                          }}
                        >
                          {showRecovered ? <EyeOff size={11} /> : <Eye size={11} />}
                        </button>
                        <button
                          onClick={handleCopy}
                          style={{
                            background: "transparent",
                            border: "none",
                            color: copied ? C.text : C.textMuted,
                            cursor: "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: 3,
                            fontFamily: MONO,
                            fontSize: 10,
                            fontWeight: 500,
                          }}
                        >
                          {copied ? <Check size={11} /> : <Copy size={11} />}
                          {copied ? "copied" : "copy"}
                        </button>
                      </div>
                    </div>
                    <div
                      style={{
                        padding: "10px 14px",
                        background: C.inputBg,
                        borderRadius: 5,
                        border: `1px solid ${C.inputBorder}`,
                        fontFamily: MONO,
                        fontSize: 13,
                        color: C.text,
                        fontWeight: 500,
                        wordBreak: "break-all",
                        WebkitTextSecurity: showRecovered ? "none" : "disc",
                      } as React.CSSProperties}
                    >
                      {recoveredValue}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {/* Warning */}
      <div
        style={{
          width: "100%",
          maxWidth: 460,
          margin: "20px auto 0",
          padding: "12px 16px",
          background: "rgba(255, 197, 66, 0.1)",
          border: "1px solid rgba(255, 197, 66, 0.3)",
          borderRadius: 7,
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <AlertTriangle size={16} style={{ color: "#886400", flexShrink: 0 }} />
        <span
          style={{
            fontFamily: SANS,
            fontSize: 12,
            color: "#886400",
            fontWeight: 500,
          }}
        >
          This is a demo app, do not store sensitive secrets
        </span>
      </div>

      {/* Footer */}
      <footer
        style={{
          marginTop: "auto",
          padding: "32px 0 20px",
          textAlign: "center",
          fontFamily: SANS,
          fontSize: 11,
          color: C.textMuted,
          letterSpacing: "0.02em",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            flexWrap: "wrap",
          }}
        >
          <span>
            Powered by Nihilium Protocol ·{" "}
            <a
              href="https://nihilium.io"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: C.textMid, textDecoration: "none", borderBottom: `1px solid ${C.divider}` }}
            >
              nihilium.io
            </a>
          </span>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <a
              href="https://x.com/nihiliumio"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: C.textMuted,
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                transition: "color 0.2s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = C.textMid)}
              onMouseLeave={(e) => (e.currentTarget.style.color = C.textMuted)}
            >
              <X size={14} />
            </a>
            <a
              href="https://www.linkedin.com/company/nihilium"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: C.textMuted,
                textDecoration: "none",
                display: "flex",
                alignItems: "center",
                transition: "color 0.2s",
              }}
              onMouseEnter={(e) => (e.currentTarget.style.color = C.textMid)}
              onMouseLeave={(e) => (e.currentTarget.style.color = C.textMuted)}
            >
              <Linkedin size={14} />
            </a>
          </span>
        </div>
        <div style={{ marginTop: 6, fontSize: 10, color: C.textMuted, opacity: 0.6, letterSpacing: "0.04em" }}>
          v{pkg.version}
        </div>
      </footer>

      {/* About Modal */}
      <AboutModal isOpen={showAboutModal} onClose={() => setShowAboutModal(false)} />
    </div>
  );
}
