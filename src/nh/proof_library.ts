import { nhsdk } from "@nihilium/client-sdk";

var localProofLibrary = nhsdk.proofLibrary;
var network_id = Number((import.meta as any).env.VITE_NETWORK_ID);
var localAddressMap = nhsdk.deployedProtocolContracts[network_id];


export { localProofLibrary, localAddressMap };