import { useState, useEffect, useRef, useCallback } from "react";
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
} from "lucide-react";
import { C, SANS, MONO, globalCSS, labelStyle } from "../constants/theme";
import { NSelect } from "./NSelect";
import { NStepper } from "./NStepper";
import { StatusLine } from "./StatusLine";
import type {
  SealStatus,
  UnsealStatus,
  UnsealMethod,
  TimelockOption,
  RevWindowOption,
} from "../types";

import { nhsdk } from "@nihilium/client-sdk";
import { unsealZKEmail, ZKEmailCollection } from "../nh/zkemailcollection";
import { getZKEmailSealingPackage } from "../nh/zkemailcollection";

function hexId(): string {
  return (
    "0x" +
    Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join("")
  );
}

export default function NihiliumVault() {
  const [mode, setMode] = useState<"seal" | "unseal">("seal");
  const [showValue, setShowValue] = useState(false);
  const [sealedValue, setSealedValue] = useState("");
  const [email, setEmail] = useState("");
  const [pipelineOpen, setPipelineOpen] = useState(false);
  const [timelock, setTimelock] = useState<TimelockOption>("none");
  const [revWindow, setRevWindow] = useState<RevWindowOption>("none");
  const [threshold, setThreshold] = useState(1);
  const [sealStatus, setSealStatus] = useState<SealStatus>("idle");
  const [sealMsg, setSealMsg] = useState("");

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
  const [sealingPackage, setSealingPackage] = useState<nhsdk.protocolTypes.SingleSealStoragePackage | null>(null);
  const [emailFocus, setEmailFocus] = useState(false);
  const [valueFocus, setValueFocus] = useState(false);
  const [unsealEmailFocus, setUnsealEmailFocus] = useState(false);

  useEffect(() => {
    if (pipelineRef.current) {
      setPipelineHeight(pipelineOpen ? pipelineRef.current.scrollHeight : 0);
    }
  }, [pipelineOpen, timelock, revWindow, threshold]);

  const handleSeal = async () => {
    if (!sealedValue.trim() || !email.trim()) return;
    setSealStatus("sealing");
    setSealMsg("Generating seal")
    const sealingPackage = await getZKEmailSealingPackage(email, sealedValue);
    setSealStatus("sealed");
    console.log("sealingPackage", sealingPackage);
    
    setSealMsg(`Sealed → ${sealingPackage.public_package.reveal_value}`);
  };

  const handleUnsealEmail = async() => {
    if (!unsealEmail.trim()) return;
    setUnsealStatus("sending");
    const unsealedValue = await unsealZKEmail(sealingPackage, (newMessage: string) => {
      setSealMsg(newMessage);
    });
    setRecoveredValue("");
    setTimeout(() => {
      setUnsealStatus("awaiting");
      setUnsealMsg("Awaiting ZKEmail proof — reply to verify ownership");
      setTimeout(() => {
        setUnsealStatus("unsealed");
        setUnsealMsg("Unsealed successfully");
        setRecoveredValue("my-super-secret-password-123");
      }, 2500);
    }, 1500);
  };

  const handleUnsealShard = () => {
    if (!shardFile) return;
    setUnsealStatus("validating");
    setUnsealMsg("Validating recovery shard...");
    setRecoveredValue("");
    setTimeout(() => {
      setUnsealStatus("unsealed");
      setUnsealMsg("Unsealed successfully");
      setRecoveredValue("my-super-secret-password-123");
    }, 2000);
  };

  const handleDrop = useCallback((e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) setShardFile(file);
  }, []);

  const handleCopy = () => {
    navigator.clipboard?.writeText(recoveredValue);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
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
        <div
          style={{
            width: 64,
            height: 64,
            margin: "0 auto 12px",
            border: `2px solid ${C.text}`,
            borderRadius: 6,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: SANS,
          }}
        >
          <span
            style={{ fontSize: 8, fontWeight: 500, color: C.textMid, lineHeight: 1, marginBottom: 1 }}
          >
            0
          </span>
          <span style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>Nh</span>
        </div>
        <h1
          style={{
            fontFamily: SANS,
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "0.18em",
            color: C.text,
          }}
        >
          NIHILIUM
        </h1>
        <span
          style={{
            fontFamily: SANS,
            fontSize: 12,
            color: C.textMuted,
            letterSpacing: "0.12em",
            fontWeight: 500,
          }}
        >
          vault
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

                {/* Email */}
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
                      style={{ ...inputBase(emailFocus), paddingLeft: 38 }}
                    />
                  </div>
                </div>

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
                      <NSelect
                        label="Timelock"
                        value={timelock}
                        onChange={(v) => setTimelock(v as TimelockOption)}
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
                  disabled={!sealedValue.trim() || !email.trim() || sealStatus === "sealing"}
                  style={btnPrimary(!sealedValue.trim() || !email.trim() || sealStatus === "sealing")}
                >
                  {sealStatus === "sealing" ? (
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />{" "}
                      Sealing...
                    </span>
                  ) : (
                    "Seal"
                  )}
                </button>

                <StatusLine status={sealStatus} message={sealMsg} />

                <p
                  style={{
                    fontFamily: SANS,
                    fontSize: 11,
                    color: C.textDim,
                    marginTop: 22,
                    lineHeight: 1.7,
                    textAlign: "center",
                    padding: "0 4px",
                  }}
                >
                  Your sealed value never exists in plaintext. Recovery requires satisfying the
                  conditions above — no party can bypass them.
                </p>
              </>
            )}

            {/* ──── UNSEAL MODE ──── */}
            {mode === "unseal" && (
              <>
                {/* Method selector */}
                <div style={{ display: "flex", gap: 10, marginBottom: 22 }}>
                  {(
                    [
                      { id: "email", icon: <Mail size={14} />, label: "ZKEmail" },
                      { id: "shard", icon: <FileKey size={14} />, label: "Recovery Shard" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        setUnsealMethod(m.id);
                        setUnsealStatus("idle");
                        setRecoveredValue("");
                      }}
                      style={{
                        flex: 1,
                        padding: "12px 14px",
                        background:
                          unsealMethod === m.id
                            ? "rgba(255,255,255,0.55)"
                            : "rgba(255,255,255,0.2)",
                        border: `1px solid ${
                          unsealMethod === m.id ? C.inputFocusBorder : C.inputBorder
                        }`,
                        borderRadius: 7,
                        color: unsealMethod === m.id ? C.text : C.textMuted,
                        fontFamily: SANS,
                        fontSize: 12,
                        fontWeight: unsealMethod === m.id ? 600 : 500,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        cursor: "pointer",
                        transition: "all 0.2s",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        gap: 7,
                      }}
                    >
                      {m.icon} {m.label}
                    </button>
                  ))}
                </div>

                {/* Email method */}
                {unsealMethod === "email" && (
                  <>
                    <div style={{ marginBottom: 16 }}>
                      <label style={labelStyle}>Email Address</label>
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
                          value={unsealEmail}
                          onChange={(e) => setUnsealEmail(e.target.value)}
                          onFocus={() => setUnsealEmailFocus(true)}
                          onBlur={() => setUnsealEmailFocus(false)}
                          placeholder="you@example.com"
                          style={{ ...inputBase(unsealEmailFocus), paddingLeft: 38 }}
                        />
                      </div>
                    </div>
                    <p
                      style={{
                        fontFamily: SANS,
                        fontSize: 12,
                        color: C.textMuted,
                        marginBottom: 18,
                        lineHeight: 1.6,
                      }}
                    >
                      A verification email will be sent. Reply to prove ownership — no links, no
                      codes.
                    </p>
                    <button
                      onClick={handleUnsealEmail}
                      disabled={!unsealEmail.trim() || isProcessing(unsealStatus)}
                      style={btnPrimary(!unsealEmail.trim() || isProcessing(unsealStatus))}
                    >
                      {isProcessing(unsealStatus) ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />{" "}
                          Processing...
                        </span>
                      ) : (
                        "Send Unseal Request"
                      )}
                    </button>
                  </>
                )}

                {/* Shard method */}
                {unsealMethod === "shard" && (
                  <>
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
                        accept=".shard,.json"
                        style={{ display: "none" }}
                        onChange={(e) => setShardFile(e.target.files?.[0] ?? null)}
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
                            Drop .shard or .json file
                          </span>
                          <span style={{ fontFamily: SANS, fontSize: 11, color: C.textDim }}>
                            or click to browse
                          </span>
                        </div>
                      )}
                    </div>
                    <p
                      style={{
                        fontFamily: SANS,
                        fontSize: 12,
                        color: C.textMuted,
                        marginBottom: 18,
                        lineHeight: 1.6,
                      }}
                    >
                      Drop your recovery shard. Generated when the package was originally sealed.
                    </p>
                    <button
                      onClick={handleUnsealShard}
                      disabled={!shardFile || isProcessing(unsealStatus)}
                      style={btnPrimary(!shardFile || isProcessing(unsealStatus))}
                    >
                      {unsealStatus === "validating" ? (
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                          <Loader2 size={14} style={{ animation: "spin 1s linear infinite" }} />{" "}
                          Validating...
                        </span>
                      ) : (
                        "Unseal with Shard"
                      )}
                    </button>
                  </>
                )}

                <StatusLine status={unsealStatus} message={unsealMsg} />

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
        Powered by Nihilium Protocol ·{" "}
        <a
          href="https://nihilium.io"
          target="_blank"
          rel="noopener noreferrer"
          style={{ color: C.textMid, textDecoration: "none", borderBottom: `1px solid ${C.divider}` }}
        >
          nihilium.io
        </a>
      </footer>
    </div>
  );
}
