import { useState } from "react";
import { C, SANS, hintStyle, labelStyle } from "../constants/theme";
import type { SelectOption } from "../types";

interface NSelectProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  hint?: string;
  disabled?: boolean;
}

export function NSelect({ label, value, onChange, options, hint, disabled = false }: NSelectProps) {
  const [focused, setFocused] = useState(false);

  return (
    <div style={{ marginBottom: 18 }}>
      <label style={labelStyle}>{label}</label>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        disabled={disabled}
        style={{
          width: "100%",
          background: C.inputBg,
          border: `1px solid ${focused ? C.inputFocusBorder : C.inputBorder}`,
          borderRadius: 7,
          padding: "10px 14px",
          color: C.text,
          fontFamily: SANS,
          fontSize: 13,
          fontWeight: 500,
          outline: "none",
          transition: "all 0.2s",
          cursor: "pointer",
          boxShadow: focused ? `0 0 0 3px ${C.inputFocusShadow}` : "none",
          appearance: "none",
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23636e72' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E")`,
          backgroundRepeat: "no-repeat",
          backgroundPosition: "right 12px center",
        }}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && <p style={hintStyle}>{hint}</p>}
    </div>
  );
}
