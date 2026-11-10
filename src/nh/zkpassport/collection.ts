import { nhsdk, toAddressMap } from "@nihilium/client-sdk";
import graph from "./zk-passport-metadata-root.json";

/**
 * The passport condition graph, compiled into a template.
 *
 * Kept in step with `@nihilium/recovery-condition-zkpassport/src/adapter.ts` in the recovery-sdk
 * repo — same graph, same datastream binding. This app drives the protocol directly rather than
 * through the recovery SDK, because its artifact is a single `.nh` file that *is* the vault, while
 * the SDK's is an empty vault plus separately stored records. Converting is a storage refactor, not
 * a feature; until then these two files have to be changed together.
 *
 * The graph is `[opening -> HashTie -> ZKPassportBirthdate]`, with HashTie tied to the opening
 * module's **metadata root hash** rather than its reveal value. The passport proof binds its
 * custom_data to HashTie's tied_hash, and tying that hash to a seal-wide value is what makes one
 * passport scan serve every processor instead of one scan each.
 */

export const DATA_STREAM_ID = "datastream";
export const OPENING_NODE_ID = "UnsealOpeningModule_0";
export const PASSPORT_MODULE = "ZKPassportBirthdateModule";
export const HASH_TIE_MODULE = "HashTieModule";

/** Template user inputs are keyed `${node_id}:${input_name}`; a bare key binds nothing, silently. */
export function nodeIdFor(moduleName: string): string {
    const node = (graph.nodes as { node_id: string; module_name: string }[])
        .find((n) => n.module_name === moduleName);
    if (!node) throw new Error(`The passport collection has no ${moduleName} node`);
    return node.node_id;
}

/**
 * Compile the graph against the standard libraries.
 *
 * Deliberately no local module or proof library. Upstream's `StandardModuleLibrary` registers the
 * real `ZKPassportBirthdateModule` and `StandardProofLibrary` its proofs, and `toAddressMap` carries
 * the verifier addresses. The override dance other integrations do predates all three, and
 * `addCustomModule` now throws on a standard name rather than shadowing it silently.
 */
export function buildPassportTemplate(network: number): nhsdk.types.UnsealConditionTemplate {
    const proofLibrary = new nhsdk.StandardProofLibrary();
    const moduleLibrary = new nhsdk.StandardModuleLibrary();

    const collection = new nhsdk.types.UnsealConditionCollection(
        graph.name, graph.description, proofLibrary, moduleLibrary);
    collection.import_from_json(graph);
    // The editor export carries `data_streams: []`. Leaving it unbound compiles a template with no
    // datastream input, which only surfaces much later as "invalid address" from the verifier.
    collection.add_data_stream(DATA_STREAM_ID, OPENING_NODE_ID, "dual_merkle_root");

    return collection.createTemplate(toAddressMap(network));
}
