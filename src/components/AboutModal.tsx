import { C, SANS } from "../constants/theme";

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AboutModal({ isOpen, onClose }: AboutModalProps) {
  if (!isOpen) return null;

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: "rgba(0, 0, 0, 0.5)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "16px",
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: "rgba(255,255,255,0.95)",
          border: `1px solid ${C.cardBorder}`,
          borderRadius: 10,
          backdropFilter: "blur(8px)",
          boxShadow: "0 4px 16px rgba(0,0,0,0.2)",
          maxWidth: 500,
          width: "100%",
          maxHeight: "80vh",
          overflow: "auto",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ padding: "24px" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 20,
            }}
          >
            <h2
              style={{
                fontFamily: SANS,
                fontSize: 18,
                fontWeight: 700,
                color: C.text,
                margin: 0,
              }}
            >
              About this app
            </h2>
            <button
              onClick={onClose}
              style={{
                background: "transparent",
                border: "none",
                color: C.textMuted,
                cursor: "pointer",
                fontSize: 24,
                lineHeight: 1,
                padding: 0,
                width: 24,
                height: 24,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              ×
            </button>
          </div>
          <div
            style={{
              fontFamily: SANS,
              fontSize: 14,
              color: C.text,
              lineHeight: 1.7,
              whiteSpace: "pre-wrap",
            }}
          >
            {`This is a demo application showcasing the Nihilium Protocol's zero-knowledge secret sealing capabilities.

The app allows you to:
• Seal secrets by utilizing the Nihilium Protocol
• Recover secrets by proving ownership via ZKEmail verification
• Store sealed packages locally as .nh files

Key features:
• Your secrets are encrypted and never stored in plaintext
• Recovery requires cryptographic proof of email ownership
• All secret sensitive cryptographic operations happen client-side

NOTE: This is a demo application. Do not use it to store sensitive or valuable secrets in production.`}
          </div>
        </div>
      </div>
    </div>
  );
}
