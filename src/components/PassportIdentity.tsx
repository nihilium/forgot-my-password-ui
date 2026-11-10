import { useState } from "react";
import { C, MONO, SANS, hintStyle, labelStyle } from "../constants/theme";
import type { PassportIdentity as Identity } from "../nh/zkpassportcollection";

interface PassportIdentityProps {
  value: Identity;
  onChange: (identity: Identity) => void;
  disabled?: boolean;
  /**
   * Sealing shows the privacy note, because that is the moment the trade is being made. Recovery
   * shows the same fields without it — by then the choice is behind the user, and what they need is
   * a reminder that a typo is why the passport might be rejected.
   */
  mode: "seal" | "recover";
}

/**
 * The identity a passport condition is sealed against, and used again to recover.
 *
 * The same fieldset in both modes on purpose: the seal deliberately does not carry the identity, so
 * recovery has to ask for it, and asking with a different-looking form would suggest it is a
 * different thing being asked for.
 */
export function PassportIdentity({ value, onChange, disabled = false, mode }: PassportIdentityProps) {
  const [focused, setFocused] = useState<string | null>(null);

  const field = (name: keyof Identity) => ({
    value: value[name],
    disabled,
    onFocus: () => setFocused(name),
    onBlur: () => setFocused(null),
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      onChange({ ...value, [name]: e.target.value }),
    style: {
      width: "100%",
      background: C.inputBg,
      border: `1px solid ${focused === name ? C.inputFocusBorder : C.inputBorder}`,
      borderRadius: 7,
      padding: "10px 14px",
      color: C.text,
      fontFamily: SANS,
      fontSize: 13,
      outline: "none",
      transition: "all 0.2s",
      boxShadow: focused === name ? `0 0 0 3px ${C.inputFocusShadow}` : "none",
    } as React.CSSProperties,
  });

  return (
    <div style={{ marginBottom: 18 }}>
      <div style={{ display: "flex", gap: 12, marginBottom: 14 }}>
        <div style={{ flex: 1 }}>
          <label style={labelStyle}>First name</label>
          <input type="text" placeholder="As in your passport" {...field("firstname")} />
        </div>
        <div style={{ flex: 1 }}>
          <label style={labelStyle}>Last name</label>
          <input type="text" placeholder="As in your passport" {...field("lastname")} />
        </div>
      </div>

      <label style={labelStyle}>Date of birth</label>
      <input type="date" max={new Date().toISOString().slice(0, 10)} {...field("birthdate")} />
      <p style={hintStyle}>
        Exactly as your passport's machine-readable zone spells them — accents and middle names are
        normalised, but a different spelling will not match.
      </p>

      {mode === "seal" ? (
        <div
          style={{
            marginTop: 14,
            padding: "11px 14px",
            background: C.warningBg,
            border: "1px solid rgba(169,118,26,0.18)",
            borderRadius: 7,
            fontFamily: SANS,
            fontSize: 12,
            lineHeight: 1.6,
            color: C.text,
          }}
        >
          <strong style={{ fontFamily: MONO, fontSize: 10, letterSpacing: "0.1em", color: C.warning }}>
            WHAT THIS COMMITS TO
          </strong>
          <p style={{ marginTop: 7 }}>
            An exact date of birth plus a name is close to an identifier. The commitment is over a
            low-entropy value, so anyone who obtains it can work the date back out — “born before
            2008” would leak almost nothing, an exact date leaks nearly everything. What it buys is a
            condition that never expires: the same passport opens this vault forever, where an age
            check eventually stops matching.
          </p>
          <p style={{ marginTop: 7, color: C.textMid }}>
            Your name and date of birth are <strong>not</strong> written into the sealed file. You
            will enter them again to recover.
          </p>
        </div>
      ) : (
        <p style={{ ...hintStyle, marginTop: 10 }}>
          The sealed file does not contain these — they are checked against it locally, so a typo is
          caught here rather than after you scan.
        </p>
      )}
    </div>
  );
}
