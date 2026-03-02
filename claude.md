# Nihilium Vault — "Seal & Recover" UI Component

## Overview

Build a single-page React component for **Nihilium Vault**, the "forgot my password" product of the Nihilium protocol. The component allows users to **seal** (store) a secret and later **unseal** (recover) it using email verification or a recovery file.

## Terminology

Nihilium does NOT use standard password-recovery language. Use this vocabulary consistently:

| Standard Term | Nihilium Term |
|---|---|
| Password / secret | **Sealed Value** |
| Store / save | **Seal** |
| Recover / retrieve | **Unseal** |
| Recovery options | **Unseal Conditions** |
| Recovery file | **Recovery Shard** |
| Forgot my password | **Unseal Request** |
| The stored package | **Sealed Package** |
| Advanced settings | **Condition Pipeline** |
| The product name | **Vault** (as in "Nihilium Vault") |

## Design Language

Match the nihilium.io website aesthetic exactly. This is a **light theme** — pale muted blue-green with dark charcoal text. Clean, clinical, minimal. Periodic-table-inspired logo branding.

### Color Palette
- **Background**: Pale powder blue-green — `#c8dfe0` to `#d0e4e5`. This is the dominant color covering the entire page. Muted, cool, almost clinical.
- **Card/surface background**: Slightly lighter or white-ish with transparency — `rgba(255,255,255,0.35)` to `rgba(255,255,255,0.5)`. Cards float above the background subtly.
- **Primary text**: Dark charcoal — `#2d3436` to `#333`. Almost black but not pure black.
- **Secondary text**: Medium gray — `#636e72` to `#6b7c80`
- **Muted/hint text**: `#8a9a9e` — light enough to recede but readable
- **Borders**: `rgba(45,52,54,0.12)` — very subtle, thin
- **Active/accent**: Dark charcoal `#2d3436` for active states (underlines, selected tabs). The site does NOT use bright accent colors — the accent IS the dark text on light background.
- **Interactive hover**: Slightly darker background `rgba(0,0,0,0.04)` on hover
- **Input backgrounds**: `rgba(255,255,255,0.5)` — white-ish, slightly translucent
- **Focus ring**: `rgba(45,52,54,0.2)` — subtle dark shadow, not colored
- **Error**: `#c0392b` muted red, not bright
- **Success/confirmed**: `#2d3436` with a checkmark — no green highlight

### Typography
- **Headings / wordmark**: Bold, geometric sans-serif — use `'DM Sans', 'Outfit', system-ui, sans-serif'`. The "NIHILIUM" wordmark is bold, tracked wide.
- **Body / descriptions**: Same sans-serif family, regular weight, comfortable line height
- **Labels and metadata**: Small, slightly tracked, could be the same font at 11-12px in uppercase or a monospace like `'JetBrains Mono', 'Fira Code', monospace`
- **Never** use Inter, Roboto, or Arial
- Overall feel: confident but understated. Not techy-dark-mode. More like a scientific paper or periodic table card.

### Surfaces & Cards
- Cards use frosted/translucent white on the blue-green background
- Very subtle borders — nearly invisible, just enough separation
- Border radius: 8px — clean but not rounded-full
- No heavy shadows. If any shadow: `0 1px 3px rgba(0,0,0,0.06)`
- Content has generous padding and whitespace

### Inputs
- White-ish translucent background on the blue-green page
- Thin charcoal border, slightly darker on focus
- Clean, no heavy focus glow — just border color change
- Placeholder text in muted gray

### Buttons
- **Primary**: Dark charcoal background (`#2d3436`), white text. Clean, flat, confident.
- **Secondary/Ghost**: Transparent with charcoal border, charcoal text
- Border radius: 7px
- No gradients, no shadows on buttons
- Hover: slightly lighter/darker shift

### Effects
- Minimal animation — smooth transitions on tab switches and collapsible sections
- No glow effects
- No gradients
- The aesthetic is **quiet confidence** — let the whitespace and the pale background do the work

## Layout & Structure

### Two-mode interface

The component has two tabs/modes at the top of the card:

1. **Seal** — Store a secret with recovery conditions
2. **Unseal** — Recover a previously sealed secret

Active tab has a dark charcoal underline. Inactive tab is muted gray text.

### Seal Mode

Fields:
- **Sealed Value** (textarea) — The secret being stored. Masked by default with a show/hide toggle (eye icon). Placeholder: `Enter the value to seal...`
- **Recovery Email** (input) — Email address for ZKEmail recovery. Placeholder: `you@example.com`
- **Seal** button (primary dark action)

**Collapsible section: "Condition Pipeline"** (collapsed by default)
- Toggle with chevron icon, smooth height animation
- Styled as a subtle expandable bar
- Inside:
  - **Timelock** — Delay before unsealing possible. Dropdown: None / 24h / 7 days / 30 days
  - **Revocation Window** — Cancel window after unseal request. Dropdown: None / 1h / 24h / 7 days
  - **Processor Threshold** — Number of processors required. Stepper: 1–5 (default 1)
  - Each field has brief muted explanatory text below it

Below the form, a small muted info line:
> "Your sealed value never exists in plaintext. Recovery requires satisfying the conditions above — no party can bypass them."

### Unseal Mode

Two recovery paths as selectable cards:

1. **ZKEmail Recovery**
   - Email input field
   - "Send Unseal Request" button (primary)
   - Helper text: "A verification email will be sent. Reply to prove ownership — no links, no codes."

2. **Recovery Shard**
   - File drop zone with dashed border
   - Accepts `.shard` or `.json` files
   - "Unseal with Shard" button
   - Helper text: "Drop your recovery shard. Generated when the package was originally sealed."

Below both:
- Status area showing progress states: idle → verifying → unsealed → failed
- Unsealed state reveals the value in a masked field with copy-to-clipboard button

### Header
"NIHILIUM" wordmark — bold, all caps, wide letter-spacing, dark charcoal. Below it in smaller muted text: "vault". Centered above the card. The logo references the periodic table element style (square border, "Nh" symbol) but for this component, text-only wordmark is fine.

### Footer
"Powered by Nihilium Protocol · nihilium.io" — small, muted, centered at bottom.

## Interaction Notes

- **Mockup/demo UI** — no backend. Simulate with timeouts.
- Seal: 2s delay → show mock sealed package ID (hex string like `0x7a3f...`)
- Unseal via email: "verification sent" → "awaiting proof" → "unsealed" with mock delays
- Unseal via shard: "validating shard" → "unsealed" with mock delay
- Condition Pipeline toggle animates height smoothly
- Inline, gentle validation (not aggressive red errors)

## Component Export
- Single default-exported React functional component
- All styles inline or via `<style>` tag — no external CSS files
- Use: React hooks (useState, useEffect, useRef), Lucide React icons
- Tailwind utility classes for basic layout; custom inline styles for the Nihilium aesthetic

## What NOT to Do
- Don't use dark backgrounds — this is a LIGHT theme
- Don't use bright accent colors (no electric green, cyan, or purple)
- Don't use heavy shadows or glow effects
- Don't use rounded-full pill buttons
- Don't use emoji
- Don't add marketing copy — this is a functional tool
- Don't use localStorage or sessionStorage
- Don't make it look like a typical crypto/web3 dark dashboard — Nihilium's identity is deliberately the opposite of that
