/** Complete module-local whatwg-fetch3.6.20 Headers constructor. Does not read
 * or replace the sandbox global Headers; preserves RN header normalization,
 * duplicate merging, iteration, and mutation methods. */
export const Headers: typeof globalThis.Headers;
