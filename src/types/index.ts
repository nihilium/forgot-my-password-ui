export type SealStatus = "idle" | "sealing" | "sealed" | "failed";

export type UnsealStatus =
  | "idle"
  | "sending"
  | "required_action"
  | "awaiting"
  | "validating"
  | "unsealed"
  | "failed";

export type UnsealMethod = "email" | "shard";

export type TimelockOption = "none" | "24h" | "7d" | "30d";

export type RevWindowOption = "none" | "1h" | "24h" | "7d";

export interface SelectOption {
  value: string;
  label: string;
}
