import { abortableRequest } from '../http/abortable-request';
import type { Drpy3Distribution } from './drpy3-bootstrap';

const keys = ['globals', 'core', 'peer', 'engine'] as const;
type AssetKey = typeof keys[number];
export type Drpy3AssetManifest = Record<AssetKey, { url: string; sha256: string; maxChars: number }>;
type Distribution = Pick<Drpy3Distribution, AssetKey>;
export type Drpy3AssetsResult = {
  distribution: Distribution;
  source: 'cache' | 'network';
  persisted: boolean;
};
type Ports = {
  manifest: Drpy3AssetManifest;
  read(): string | undefined;
  write(value: string): void;
  fetchText(url: string, signal: AbortSignal): Promise<string>;
  digest(text: string): Promise<string>;
  candidates?(url: string): readonly string[];
};
type Flight = { control: AbortController; promise: Promise<Drpy3AssetsResult>; users: number; settled: boolean };

/** Acquire a complete immutable distribution. The caller controls transport,
 * storage and the digest primitive; cached and fetched contents are verified. */
export function createDrpy3AssetLoader(ports: Ports) {
  for (const key of keys) {
    const item = ports.manifest[key];
    if (!item || !/^https:\/\//.test(item.url) || !/^[a-f0-9]{64}$/i.test(item.sha256) ||
        !Number.isSafeInteger(item.maxChars) || item.maxChars < 1)
      throw Error('引擎资源清单无效');
  }
  let flight: Flight | undefined;
  const cancelled = (signal: AbortSignal) => {
    if (signal.aborted) throw signal.reason ?? Error('引擎加载已取消');
  };
  const verify = async (key: AssetKey, text: unknown, signal: AbortSignal) => {
    if (typeof text !== 'string' || !text || text.length > ports.manifest[key].maxChars) return false;
    cancelled(signal);
    const hash = await ports.digest(text);
    cancelled(signal);
    return hash.toLowerCase() === ports.manifest[key].sha256.toLowerCase();
  };
  const fetchVerified = async (key: AssetKey, signal: AbortSignal) => {
    const original = ports.manifest[key].url;
    const candidates = [...new Set([original, ...(ports.candidates?.(original) ?? [])])].slice(0, 32);
    const control = new AbortController();
    const cancel = () => control.abort(signal.reason);
    signal.addEventListener('abort', cancel, {once:true});
    if (signal.aborted) cancel();
    let next = 0, firstError:unknown;
    const worker = async ():Promise<string> => {
      while (next < candidates.length) {
        cancelled(control.signal);
        const url = candidates[next++];
        try {
          const text = await abortableRequest(() => ports.fetchText(url, control.signal), control.signal);
          if (!(await verify(key, text, control.signal))) throw Error(`引擎资源校验失败：${key}`);
          return text;
        } catch (error) {
          if (control.signal.aborted) throw error;
          firstError ??= error;
        }
      }
      throw firstError ?? Error(`引擎资源下载失败：${key}`);
    };
    try {
      return await Promise.any(Array.from({length:Math.min(3, candidates.length)}, () => worker()));
    } catch {
      cancelled(signal);
      throw firstError ?? Error(`引擎资源下载失败：${key}`);
    } finally {
      signal.removeEventListener('abort', cancel);
      control.abort();
    }
  };
  const run = async (signal: AbortSignal): Promise<Drpy3AssetsResult> => {
    cancelled(signal);
    let raw: string | undefined;
    try { raw = ports.read(); } catch { /* downloading may still work */ }
    if (raw) {
      let cached: unknown;
      try { cached = JSON.parse(raw); } catch { cached = undefined; }
      if (cached && typeof cached === 'object' && !Array.isArray(cached) &&
          'schema' in cached && cached.schema === 1 && 'files' in cached &&
          cached.files && typeof cached.files === 'object' && !Array.isArray(cached.files)) {
        const candidate = cached.files as Record<string, unknown>;
        const checks = await Promise.all(keys.map(key => verify(key, candidate[key], signal)));
        if (checks.every(Boolean)) {
          const distribution = Object.fromEntries(keys.map(key => [key, candidate[key]])) as Distribution;
          return { distribution, source:'cache', persisted:true };
        }
      }
    }
    cancelled(signal);
    const control = new AbortController();
    const cancel = () => control.abort(signal.reason);
    signal.addEventListener('abort', cancel, { once:true });
    try {
      if (signal.aborted) cancel();
      const pairs = await Promise.all(keys.map(async key => {
        const text = await fetchVerified(key, control.signal);
        return [key, text] as const;
      }));
      cancelled(signal);
      const distribution = Object.fromEntries(pairs) as Distribution;
      let persisted = false;
      try {
        ports.write(JSON.stringify({ schema:1, files:distribution }));
        persisted = true;
      } catch { /* verified data remains usable in this process */ }
      return { distribution, source:'network', persisted };
    } catch (error) {
      control.abort();
      throw error;
    } finally {
      signal.removeEventListener('abort', cancel);
    }
  };
  return {
    async load(signal?: AbortSignal): Promise<Drpy3AssetsResult> {
      if (signal?.aborted) throw signal.reason ?? Error('引擎加载已取消');
      if (!flight) {
        const current: Flight = { control:new AbortController(), promise:undefined as unknown as Promise<Drpy3AssetsResult>, users:0, settled:false };
        flight = current;
        current.promise = run(current.control.signal).finally(() => {
          current.settled = true;
          if (flight === current) flight = undefined;
        });
      }
      const current = flight;
      current.users++;
      try {
        return signal ? await abortableRequest(() => current.promise, signal) : await current.promise;
      } finally {
        current.users--;
        if (!current.users && !current.settled) {
          if (flight === current) flight = undefined;
          current.control.abort();
        }
      }
    },
  };
}
