import { Check, Clock, AlertTriangle, Loader2 } from "lucide-react";
import { C, MONO } from "../constants/theme";
import type { SealStatus, UnsealStatus } from "../types";

interface StatusLineProps {
  status: SealStatus | UnsealStatus;
  message: string;
}

export function StatusLine({ status, message }: StatusLineProps) {
  if (status === "idle") return null;

  const isError = status === "failed";
  const isSuccess = status === "unsealed" || status === "sealed";
  const isSpinning = status === "sealing" || status === "sending" || status === "validating";

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        padding: "11px 14px",
        marginTop: 16,
        background: isError ? C.errorBg : isSuccess ? C.successBg : "rgba(45,52,54,0.04)",
        borderRadius: 7,
        border: `1px solid ${isError ? "rgba(192,57,43,0.12)" : C.divider}`,
        fontFamily: MONO,
        fontSize: 12,
        fontWeight: 500,
        color: isError ? C.error : isSuccess ? C.text : C.textMid,
        transition: "all 0.3s",
      }}
    >
      {isSpinning ? (
        <Loader2 size={14} style={{ animation: "spin 1s linear infinite", flexShrink: 0 }} />
      ) : status === "awaiting" ? (
        <Clock size={14} style={{ flexShrink: 0 }} />
      ) : isSuccess ? (
        <Check size={14} style={{ flexShrink: 0 }} />
      ) : isError ? (
        <AlertTriangle size={14} style={{ flexShrink: 0 }} />
      ) : null}
      <span>{message}</span>
    </div>
  );
}
