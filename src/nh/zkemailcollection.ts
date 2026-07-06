import { nhsdk, getFullDatastreams, getFullProcessors, getProcessorEndpoint, getDefaultUnsealingProcess, setApiEndpoint } from "@nihilium/client-sdk";
import { localProofLibrary, localAddressMap } from "./proof_library";
import {localModuleLibrary} from "./module_library";
import zkemailjson from "./zk-email-hash-tied.json";
import { hashEmailAddress } from "./utils";
import { standardModules } from "@nihilium/client-sdk";
var NihiliumPaymentProviderClientAPIKEY_DO_NOT_USE = nhsdk.NihiliumPaymentProviderClientAPIKEY_DO_NOT_USE;

//import { DefaultAnchoredOpeningProofModule } from "../../../nihilium-core/packages/privacy-lib/dist/lib/unseal_conditions/modules/standard_modules/default_anchored_opening_module";
//import { ZKEmailModule } from "../../../nihilium-core/packages/privacy-lib/dist/lib/unseal_conditions/modules/standard_modules/ZKEmail";
const emailServiceUrl = (import.meta as any).env.VITE_EMAIL_SERVICE_URL as string;
var apiUrl = (import.meta as any).env.VITE_BASE_API_URL;
console.log(apiUrl);
setApiEndpoint(apiUrl);
/**
 * 
 * Converts a bigint to a Uint8Array for use as a cryptographic key
 */
function bigintToBytes(bigintValue: bigint, byteLength: number = 32): Uint8Array {
    const buffer = new ArrayBuffer(byteLength);
    const bytes = new Uint8Array(buffer);
    let value = bigintValue;
    for (let i = byteLength - 1; i >= 0; i--) {
        bytes[i] = Number(value & 0xFFn);
        value = value >> 8n;
    }
    return bytes;
}

/**
 * Encrypts a string value using AES-GCM with a bigint secret as the key
 * @param secret - The bigint secret to use as the encryption key
 * @param value - The string value to encrypt
 * @returns An object containing the encrypted data, IV, and other metadata
 */
export async function encryptValue(secret: bigint, value: string): Promise<{
    ciphertext: string;
    iv: string;
    algorithm: string;
}> {
    // Convert bigint secret to bytes for AES-256 (32 bytes = 256 bits)
    const keyMaterial = bigintToBytes(secret, 32);
    
    // Import the key material
    const cryptoKey = await crypto.subtle.importKey(
        'raw',
        keyMaterial as BufferSource,
        { name: 'AES-GCM' },
        false,
        ['encrypt']
    );
    
    // Generate a random IV (12 bytes for GCM)
    const iv = crypto.getRandomValues(new Uint8Array(12));
    
    // Convert string to bytes
    const encoder = new TextEncoder();
    const plaintext = encoder.encode(value);
    
    // Encrypt the value
    const ciphertext = await crypto.subtle.encrypt(
        {
            name: 'AES-GCM',
            iv: iv
        },
        cryptoKey,
        plaintext
    );
    
    // Convert to base64 for storage
    const ciphertextBase64 = btoa(String.fromCharCode(...new Uint8Array(ciphertext)));
    const ivBase64 = btoa(String.fromCharCode(...iv));
    
    return {
        ciphertext: ciphertextBase64,
        iv: ivBase64,
        algorithm: 'AES-GCM'
    };
}

/**
 * Decrypts an encrypted value using AES-GCM with a bigint secret as the key
 * @param encryptedData - The encrypted data object containing ciphertext, IV, and algorithm
 * @param secret - The bigint secret used for encryption
 * @returns The decrypted string value
 */
export async function decryptValue(
    encryptedData: {
        ciphertext: string;
        iv: string;
        algorithm: string;
    },
    secret: bigint
): Promise<string> {
    // Convert bigint secret to bytes
    const keyMaterial = bigintToBytes(secret, 32);
    
    // Import the key material
    const cryptoKey = await crypto.subtle.importKey(
        'raw',
        keyMaterial as BufferSource,
        { name: 'AES-GCM' },
        false,
        ['decrypt']
    );
    
    // Decode base64 strings
    const ciphertext = Uint8Array.from(atob(encryptedData.ciphertext), c => c.charCodeAt(0));
    const iv = Uint8Array.from(atob(encryptedData.iv), c => c.charCodeAt(0));
    
    // Decrypt the value
    const plaintext = await crypto.subtle.decrypt(
        {
            name: 'AES-GCM',
            iv: iv
        },
        cryptoKey,
        ciphertext
    );
    
    // Convert bytes back to string
    const decoder = new TextDecoder();
    return decoder.decode(plaintext);
}

export var ZKEmailCollection = new nhsdk.UnsealConditionCollectionTypes.UnsealConditionCollection(
    "ZKEmailCollection", "", localProofLibrary, localModuleLibrary);
    ZKEmailCollection.import_from_json(zkemailjson);
    //TODO ugly hack needs to come from the file
    ZKEmailCollection.add_data_stream("datastream", "UnsealOpeningModule_0", "dual_merkle_root");






export async function getZKEmailSealingProcess(): Promise<nhsdk.ClientSingleShareSealingProcess> {
    
    var ZKEmailTemplate = ZKEmailCollection.createTemplate(localAddressMap);
    

    var datastreams = await getFullDatastreams();
    var processors = await getFullProcessors();

    
    var dataStream = datastreams[0];
    var processorEndpoint = processors[0];

    const resolvedDataStream = new nhsdk.DataStreamClient(dataStream.getUrl());
    await resolvedDataStream.initialize();
    // const resolvedProcessorEndpoint = await getProcessorEndpoint(processorEndpoint.url);
    var API_KEY = "nih_633637bc3db10469c3951832ffe52c9113f3fd71bedc964f76b3a947c7e44bcb"
      
      // console.log(merkleTreeContractAddress);
      
      const paymentProvider = new NihiliumPaymentProviderClientAPIKEY_DO_NOT_USE(
        apiUrl, API_KEY);
    // const seal = await ZKEmailTemplate.compile({
    //     "ZKEmailModule_1:email_address_hash": BigInt(hashEmailAddress(email)),
    // }, {
    //     "datastream" : datastreams[0].getAddress(),
    // });

    const sealingProcess = new nhsdk.ClientSingleShareSealingProcess(processorEndpoint, 
        [resolvedDataStream], ZKEmailTemplate,{}, paymentProvider);
    
    return sealingProcess;
}







export async function getZKEmailSealingPackage(email: string, value: string): Promise<nhsdk.protocolTypes.SingleSealStoragePackage>{
    const sealingProcess = await getZKEmailSealingProcess();
    const newSecret = nhsdk.cryptoTools.generateRandom248BitNumber()
    const metadataRoot = nhsdk.cryptoTools.generateRandom248BitNumber()
    var datastreams = await getFullDatastreams();
    var datastream = datastreams[0];
    await datastream.initialize();
    await sealingProcess.initialize(newSecret, metadataRoot, { 
        "email_address_hash": BigInt(hashEmailAddress(email)) } ,
        { "datastream" : datastream.getAddress() } );
    const sealingCommitment = await sealingProcess.request_commitment_to_processor();
    //AES encrypt the value
    const encryptedValue = await encryptValue(newSecret, value);
    sealingCommitment.private_package.proving_hints = {
        "email" : email,
        "encrypted_value": encryptedValue
    }   

    return sealingCommitment;
}


export async function unsealZKEmail(sealingPackage: nhsdk.protocolTypes.SingleSealStoragePackage, 
    callback:(update:String ) => void): Promise<string> {
        var dataStreams = await getFullDatastreams();
        
        const resolvedDataStream = dataStreams[0]
        await resolvedDataStream.initialize();
        var processorEndpoints = await getFullProcessors();
        var processorEndpoint = processorEndpoints[0];
        var template =nhsdk.CollectionTemplateTypes.from_json(sealingPackage.private_package.unseal_template, localProofLibrary, localModuleLibrary)
        /*
var template = from_json(single_seal.private_package.unseal_template, 
      new StandardProofLibrary(), new StandardModuleLibrary());
        */
        
    const unsealingProcess = new nhsdk.ClientSingleShareUnsealingProcess(
        processorEndpoint,
        ZKEmailCollection,
        template ,
        {[resolvedDataStream.getAddress()]: resolvedDataStream}, 
        sealingPackage);
    await unsealingProcess.initialize();
    await unsealingProcess.publish_reveal_value(resolvedDataStream.getAddress());
    
    callback("Sending recovery email...");
    //call url
    var hashTiedPreimage = nhsdk.cryptoTools.generateRandom248BitNumber()
    var hashTiedHash = nhsdk.utils.toPaddedHex(nhsdk.cryptoTools.poseidonTools.poseidon1([hashTiedPreimage]))
    var emailSubject = hashTiedHash// nhsdk.utils.toPaddedHex(BigInt(sealingPackage.public_package.reveal_value.toString()))
    var revealValue = nhsdk.utils.toPaddedHex(BigInt(sealingPackage.public_package.reveal_value));
    const response = await fetch(`${emailServiceUrl}/recovery`, {
        method: "POST",
        body: JSON.stringify({
            "recovery_id": emailSubject,
	        "recovery_secret": emailSubject,
            "email": sealingPackage.private_package.proving_hints.email }),
        headers: {
            "Content-Type": "application/json"
        }
    });
  
    callback("Recovery email sent. Awaiting reply...");
    while (true) {

        //localhost:3001/recovery/0xaaaaaaaaaaaaaaaaaaaaaaaaaaaabaef/proofs
        try {
        const response = await fetch(`${emailServiceUrl}/recovery/${emailSubject}/proofs`, {
            method: "POST",
        });
        const data = await response.json();
        if (data.status == "accepted") {
            break;
        }
        
        } catch (error) {
            console.error("Error sending recovery email:", error);
            
        }
        
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
    callback("Email reply received. Awaiting ZKEmail proof to be finished...");
    callback("Email recieved. Awaiting anchoring to be provable...");
    await unsealingProcess.await_reveal_value_to_be_provable();
    var emailProof = "";
    var emailPublicSignals = []
    while (true) {
        //localhost:3001/recovery/0xaaaaaaaaaaaaaaaaaaaaaaaaaaaabaef/proofs
        try {
        const response = await fetch(`${emailServiceUrl}/recovery/${emailSubject}/proofs/${emailSubject}`);
        const data = await response.json();
        if (data.status == "finished") {
            emailProof = data.proof.hex;
            if(emailProof.slice(0, 2) != "0x") {
                emailProof = "0x" + emailProof;
            }
            emailPublicSignals = data.publicSignals;
            break;
        }
        if (data.status == "queued") {
            callback("Email proving queued. Position in queue: " + data.queuePosition);
        }
        if (data.status == "proving") {
            callback("Email proving in progress. Waiting for proof...");
        }
        } catch (error) {
            console.error("Error getting proofs:", error);
         //   break;
        }
        await new Promise(resolve => setTimeout(resolve, 1000));
    }
    
   
    var proofs: any[] = []
      var public_inputs: any[][] = []
      var proof_index = 0;
      const modules = unsealingProcess.getModulesForPath(proof_index);
      var outputs: any = {};
      for (var module of modules) {
        switch (module.compiled_module.module_id) {
          case "UnsealOpeningModule_0":
            callback("Producing proof for UnsealOpeningModule...");
            
            var typedModule = module.module as standardModules.DefaultAnchoredOpeningProofModule;
            //TODO pass merkleProofs if available
            var result = await typedModule.produce_proofs(unsealingProcess.dataStreams[0], unsealingProcess.processor,
                sealingPackage.private_package.proof, sealingPackage.private_package.public_signals);
            for (var proof of result.proofs as string[]) {
              proofs.push(proof);
            }
            for (var public_input of result.public_inputs) {
              public_inputs.push(public_input);
            }
            outputs = result.outputs;
            break;

          case "HashTieModule_2":
            callback("Producing HashTied proof...");
            var zkEmailHashTiedModule = module.module as standardModules.HashTieModule;
            var result = await zkEmailHashTiedModule.produce_proofs(
                hashTiedPreimage.toString(), sealingPackage.public_package.reveal_value)
            for (var proof of result.proofs as string[]) {
              proofs.push(proof);
            }
            for (var public_input of result.public_inputs) {
                public_inputs.push(public_input);
              }
              
            break;
          case "ZKEmailModule_1":
            callback("Producing proof for ZKEmailModule...");
            var zkEmailModule = module.module as standardModules.ZKEmailModule;
            var result = await zkEmailModule.produce_proofs(emailProof, emailPublicSignals)
            
            for (var proof of result.proofs as string[]) {
              proofs.push(proof);
            }
            for (var public_input of result.public_inputs) {
              public_inputs.push(public_input);

            }
            break;
          default:
            throw "Unknown module";
        }              
      }
      callback("Proofs produced. Unsealing...");
      var unsealResult = await unsealingProcess.unseal_request_to_processor(proof_index, proofs, public_inputs);
      callback("Processing unseal response...");
      var final_result = await unsealingProcess.process_unseal_response(unsealResult);
      callback("Unseal response processed. Returning value...");
      var decryptedValue = await decryptValue(sealingPackage.private_package.proving_hints.encrypted_value, final_result);
      
      return decryptedValue;

}
    