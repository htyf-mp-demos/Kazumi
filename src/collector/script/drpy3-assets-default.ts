import { storage } from '@/services/storage';
import { requestSourceRulesRepoText } from '../http/source-rules-repo-client';
import { createDrpy3AssetLoader, type Drpy3AssetManifest } from './drpy3-assets';
import type { ScriptRuntimeConfig } from './ScriptRuntimeHost';
import { createScriptRuleStore } from './script-rule-store';
import parserBundle from './drpy3-parser.json';
import { githubMirrorCandidates } from '../utils';

/** Fixed upstream revision. The runtime is fetched on demand rather than
 * embedding the upstream bundle in the application. */
export const DRPY3_REVISION = 'e5b89fd779de2a7552feec74d5bd020962ccd2f2';
const root = `https://raw.githubusercontent.com/hjdhnx/drpy3/${DRPY3_REVISION}/dist/`;
export const DRPY3_ASSETS: Drpy3AssetManifest = {
  globals: { url:`${root}drpy3-globals-capture.js`, sha256:'34b6bec266f905f641deafc5416473c3924aa3dc3406dadda32a8e4c6de78c6d', maxChars:16384 },
  core: { url:`${root}drpy-core-lite.min.js`, sha256:'e88c529cdfe280177216efb44b14a503e32319932333896f22fe59304cd88d8e', maxChars:1048576 },
  peer: { url:`${root}drpy3-peer.js`, sha256:'a4f5945e03205271c58c5315fdf69c397e5e2e6df2e9c02d173d246e05a1dcf1', maxChars:16384 },
  engine: { url:`${root}drpy3.esm.min.js`, sha256:'8667743578a94f0f8caeded099927a4e5bec50097373a862800a2225ceff465a', maxChars:131072 },
};
export const DRPY3_CACHE_KEY = `kazumi-drpy3-assets:${DRPY3_REVISION}`;

/** The host list includes expo-crypto; availability in a running host still
 * needs platform verification. No unverified response is ever cached. */
export const defaultDrpy3AssetLoader = createDrpy3AssetLoader({
  manifest: DRPY3_ASSETS,
  read: () => storage.getString(DRPY3_CACHE_KEY),
  write: value => storage.set(DRPY3_CACHE_KEY, value),
  fetchText: (url, signal) => requestSourceRulesRepoText(url, signal),
  candidates: githubMirrorCandidates,
  digest: text => {
    // A missing optional native module must not crash the app at startup.
    const { CryptoDigestAlgorithm, digestStringAsync } = require('expo-crypto') as typeof import('expo-crypto');
    return digestStringAsync(CryptoDigestAlgorithm.SHA256, text);
  },
});

/** The caller must supply the rule-specific network policy. */
export function createDefaultDrpy3Runtime(
  requestForSource: ScriptRuntimeConfig['requestForSource'],
): ScriptRuntimeConfig {
  return {
    distribution: async signal => ({
      ...(await defaultDrpy3AssetLoader.load(signal)).distribution,
      parser: parserBundle.code,
    }),
    requestForSource,
    storeForSource: source => createScriptRuleStore(storage, source.name),
    timeoutMs:45000,
  };
}
