import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The page is served cross-origin isolated by default, which unlocks SharedArrayBuffer and with it
// the multi-threaded arkworks prover. Set ISOLATED=0 to turn it off (single-threaded prover).
// COEP "credentialless" keeps no-cors loads such as the Google Fonts stylesheet working; IPFS
// (Pinata) sends CORS headers. Production must send the same two headers (see README / nginx).
const isolation =
  process.env.ISOLATED === "0"
    ? undefined
    : { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "credentialless" };

export default defineConfig({
  plugins: [react()],
  // ES workers: the SDK's multi-threaded prover spawns `new Worker(new URL(...), { type: "module" })`,
  // which Vite's default "iife" worker format cannot build.
  worker: { format: "es" },
  server: {
    host: true, // Listen on all interfaces
    watch: {
      usePolling: true,
    },
    headers: isolation,
  },
  preview: {
    headers: isolation,
  },
});
