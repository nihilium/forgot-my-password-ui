import type { BirthdateRange } from "@nihilium/client-sdk/zkpassport";

/**
 * The identity a passport has to match, and the date normalization both halves of the ceremony
 * depend on agreeing about.
 *
 * Ported from `@nihilium/recovery-condition-zkpassport/src/birthdate.ts`; the two must stay in step,
 * because a seal made by one and opened by the other has to reach the same field element. See that
 * file for the full reasoning — the short version is that ZKPassport's app and its commitment helper
 * disagree at two edges, and a disagreement is a paid seal that can never be opened.
 */

export interface PassportIdentity {
    /** Exact date of birth, `"YYYY-MM-DD"`. */
    birthdate: string;
    /** Given name, as romanized in the passport's machine-readable zone. */
    firstname: string;
    /** Surname, as romanized in the passport's machine-readable zone. */
    lastname: string;
}

/**
 * Seconds between 1900-01-01 and the Unix epoch — the offset that makes a pre-1970 date of birth
 * representable at all, since the commitment encodes its bounds as unsigned integers.
 */
const SECONDS_1900_TO_1970 = 2_208_988_800;

/** How ZKPassport encodes one end of a birthdate range: offset applied unless the value is 0. */
function encodedBound(epochSeconds: number): number {
    return epochSeconds === 0 ? 0 : epochSeconds + SECONDS_1900_TO_1970;
}

/** The same calendar day as midnight UTC, or an explanation of why it cannot be used. */
export function normalizeBirthdate(value: string | Date): Date {
    const parsed = typeof value === "string" ? parseIsoDate(value) : value;
    if (!(parsed instanceof Date) || Number.isNaN(parsed.getTime())) {
        throw new Error(`"${String(value)}" is not a date. Use YYYY-MM-DD.`);
    }

    const utcMidnight = new Date(Date.UTC(
        parsed.getUTCFullYear(), parsed.getUTCMonth(), parsed.getUTCDate()));

    const encoded = encodedBound(Math.floor(utcMidnight.getTime() / 1000));
    if (encoded === 0) {
        // 1900-01-01 and 1970-01-01 both encode to 0, which is ZKPassport's "no bound" sentinel, so
        // the seal would commit to an unbounded range instead of to this date. Dates either side of
        // them are fine -- a pre-1970 birthdate is entirely supported.
        throw new Error(
            "1900-01-01 and 1970-01-01 cannot be used as a date of birth: they collide with " +
            "ZKPassport's \"no bound\" value.");
    }
    if (encoded < 0) {
        throw new Error("Dates before 1900-01-01 cannot be committed to.");
    }
    if (utcMidnight.getTime() > Date.now()) {
        throw new Error("A date of birth cannot be in the future.");
    }
    return utcMidnight;
}

/** An exact date of birth, as the range `eq("birthdate", d)` produces: one day, both ends. */
export function birthdateRangeFor(value: string | Date): BirthdateRange {
    const birthdate = normalizeBirthdate(value);
    return { min: birthdate, max: birthdate };
}

/** Whether the form is complete enough to seal, without throwing at the user mid-typing. */
export function identityError(identity: Partial<PassportIdentity>): string | null {
    if (!identity.firstname?.trim()) return "A first name is required.";
    if (!identity.lastname?.trim()) return "A last name is required.";
    if (!identity.birthdate?.trim()) return "A date of birth is required.";
    try {
        normalizeBirthdate(identity.birthdate);
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
    return null;
}

/** Parsed strictly: `new Date("1990-5-4")` is *local* time, a different day in some zones. */
function parseIsoDate(value: string): Date {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (!match) return new Date(NaN);
    const [, year, month, day] = match;
    const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
    // Date.UTC rolls 2023-02-30 forward into March rather than rejecting it.
    if (date.getUTCMonth() !== Number(month) - 1 || date.getUTCDate() !== Number(day)) {
        return new Date(NaN);
    }
    return date;
}
