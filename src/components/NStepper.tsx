import { C, MONO, hintStyle, labelStyle } from "../constants/theme";

interface NStepperProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  hint?: string;
  disabled?: boolean;
}

export function NStepper({ label, value, onChange, min = 1, max = 5, hint, disabled = false }: NStepperProps) {
  return (
    <div style={{ marginBottom: 18 }}>
      <label style={labelStyle}>{label}</label>
      <div style={{ display: "flex", alignItems: "center", gap: 0 }}>
        {[...Array(max - min + 1)].map((_, i) => {
          const v = min + i;
          const active = v <= value;
          return (
            <button
              key={v}
              onClick={() => onChange(v)}
              disabled={disabled}
              style={{

                width: 42,
                height: 38,
                background: active ? C.btnPrimary : C.inputBg,
                color: active ? C.btnPrimaryText : C.textMuted,
                border: `1px solid ${active ? C.btnPrimary : C.inputBorder}`,
                fontFamily: MONO,
                fontSize: 13,
                fontWeight: 600,
                cursor: disabled ? "not-allowed" : "pointer",
                borderRadius: i === 0 ? "7px 0 0 7px" : i === max - min ? "0 7px 7px 0" : 0,
                marginLeft: i > 0 ? -1 : 0,
                transition: "all 0.15s",
                position: "relative",
                zIndex: active ? 1 : 0,
                
              }}
            >
              {v}
            </button>
          );
        })}
      </div>
      {hint && <p style={hintStyle}>{hint}</p>}
    </div>
  );
}
