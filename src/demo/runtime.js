// The model-card's runtime in the demo build.
//
// The real card download, verifies and loads a 1.1 GB GGUF into wllama. The
// demo has no files to download, so this module reports a ready engine and
// the same configuration shape the settings card expects. The card therefore
// reads "ready" instead of suggesting a download the demo does not need.

import { demoEngine } from './extract.js';

export const localEngine = demoEngine;

export function probeRuntime() {
    return {
        simd: true,
        relaxed: true,
        jspi: true,
        threads: false,
        opfs: true,
        isolated: false,
        hardwareConcurrency: 4,
        deviceMemory: 8,
        usable: true,
        mode: 'demo',
    };
}

export function defaultConfig() {
    return {
        threads: 1,
        threadsBatch: 1,
        context: 4096,
        batch: 256,
        ubatch: 256,
        kvType: 'q4_0',
        flashAttention: true,
        maxOutputTokens: 1024,
        temperature: 0.1,
        topK: 50,
        topP: 1,
        minP: 0,
        repeatPenalty: 1.1,
        imageMinTokens: 64,
        imageMaxTokens: 512,
        vision: true,
    };
}