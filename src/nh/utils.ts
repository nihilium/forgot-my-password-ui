// import { poseidon9 } from "poseidon-lite";


// export function hashEmailAddress(emailAddress: string): string {
//     // Convert email address string to bytes
//     const emailBytes = new TextEncoder().encode(emailAddress);
  
//     // Pack into 9 field elements following the Noir circuit logic
//     const senderPacked: bigint[] = new Array(9).fill(0n);
  
//     // Chunks 0-7: 31 bytes each
//     for (let chunk = 0; chunk < 8; chunk++) {
//       let packed = 0n;
//       let power = 1n;
//       for (let j = 0; j < 31; j++) {
//         const byteIdx = chunk * 31 + j;
//         if (byteIdx < emailBytes.length) {
//           packed = packed + BigInt(emailBytes[byteIdx]) * power;
//         }
//         power = power * 256n;
//       }
//       senderPacked[chunk] = packed;
//     }
  
//     // Chunk 8: remaining 8 bytes (indices 248..255)
//     let packed = 0n;
//     let power = 1n;
//     for (let j = 0; j < 8; j++) {
//       const byteIdx = 248 + j;
//       if (byteIdx < emailBytes.length) {
//         packed = packed + BigInt(emailBytes[byteIdx]) * power;
//       }
//       power = power * 256n;
//     }
//     senderPacked[8] = packed;
  
//     // Hash using Poseidon hash_9 (BN254) - matching poseidon::bn254::hash_9
//     const hash = poseidon9(senderPacked);
  
//     // Convert to hex string with "0x" prefix, padded to 64 hex characters (32 bytes)
//     const hexString = hash.toString(16);
//     const paddedHex = hexString.padStart(64, "0");
    
//     return "0x" + paddedHex;
//   }