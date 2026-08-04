import { Loader2 } from "lucide-react";
import { C, MONO } from "../constants/theme";

export interface SealProgressValue {
  message: string;
  completed: number;
  total: number;
}

/**
 * Determinate progress for a seal. Sealing runs one ZK proof per processor, so a 5-of-5 seal is five
 * multi-second proofs; without this it is a single spinner for minutes.
 *
 * The steps are counted, not time-weighted — a paid POST is fast and a proof is seconds — so the bar
 * advances unevenly. The message ("Proving share 2 of 5") is the real signal; the bar only shows that
 * there is an end to it.
 */
export function SealProgress({ value }: { value: SealProgressValue | null }) {
  if (!value) return null;

  const pct = value.total > 0 ? Math.round((value.completed / value.total) * 100) : 0;

  return (
    <div
      style={{
        marginTop: 16,
        padding: "11px 14px",
        background: "rgba(45,52,54,0.04)",
        borderRadius: 7,
        border: `1px solid ${C.divider}`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 8,
          fontFamily: MONO,
          fontSize: 12,
          fontWeight: 500,
          color: C.textMid,
          marginBottom: 9,
        }}
      >
        <Loader2 size={14} style={{ animation: "spin 1s linear infinite", flexShrink: 0 }} />
        <span style={{ flex: 1 }}>{value.message}</span>
        <span style={{ color: C.textMuted, flexShrink: 0 }}>
          {value.completed}/{value.total}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={value.completed}
        aria-valuemin={0}
        aria-valuemax={value.total}
        style={{
          height: 4,
          borderRadius: 2,
          background: "rgba(45,52,54,0.1)",
          overflow: "hidden",
        }}
      >
        <div
          style={{
            width: `${pct}%`,
            height: "100%",
            background: C.btnPrimary,
            borderRadius: 2,
            transition: "width 0.35s ease",
          }}
        />
      </div>
    </div>
  );
}
