import type React from "react";

export const C = {
  bg: "#c8dfe0",
  card: "rgba(255,255,255,0.38)",
  cardBorder: "rgba(45,52,54,0.1)",
  inputBg: "rgba(255,255,255,0.55)",
  inputBorder: "rgba(45,52,54,0.15)",
  inputFocusBorder: "rgba(45,52,54,0.4)",
  inputFocusShadow: "rgba(45,52,54,0.08)",
  text: "#2d3436",
  textMid: "#636e72",
  textMuted: "#8a9a9e",
  textDim: "#a8b8bc",
  btnPrimary: "#2d3436",
  btnPrimaryText: "#ffffff",
  btnGhost: "transparent",
  hover: "rgba(0,0,0,0.03)",
  error: "#c0392b",
  errorBg: "rgba(192,57,43,0.06)",
  // successBg is the neutral "finished" panel used by StatusLine; `success` is the green used for the
  // affirmative marks (an eligible recovery domain), which the neutral tone cannot carry.
  successBg: "rgba(45,52,54,0.06)",
  success: "#1e8449",
  successTint: "rgba(30,132,73,0.07)",
  warning: "#a9761a",
  warningBg: "rgba(169,118,26,0.07)",
  divider: "rgba(45,52,54,0.08)",
} as const;

export const SANS = "'DM Sans','Outfit',system-ui,sans-serif";
export const MONO = "'JetBrains Mono','Fira Code','SF Mono',monospace";

export const globalCSS = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500&display=swap');
*{box-sizing:border-box;margin:0;padding:0}
::selection{background:rgba(45,52,54,0.15)}
@keyframes spin{from{transform:rotate(0deg)}to{transform:rotate(360deg)}}
`;

export const labelStyle: React.CSSProperties = {
  fontFamily: MONO,
  fontSize: 10,
  textTransform: "uppercase",
  letterSpacing: "0.1em",
  color: C.textMuted,
  display: "block",
  marginBottom: 7,
  fontWeight: 500,
};

export const hintStyle: React.CSSProperties = {
  fontFamily: SANS,
  fontSize: 11,
  color: C.textDim,
  marginTop: 5,
  lineHeight: 1.5,
};
