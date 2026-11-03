import { DrpySourceDriver, type DrpySource } from './drpy-source-driver';
import { ScriptSessionPool, type ScriptPoolHandle } from './script-session-pool';
import type { PluginRule } from '../models/plugin-rule';
import type { ScriptDriverFactory } from '../engine/rule-engine';
import { localScriptUrl } from './local-script-bundle';
import { abortableRequest } from '../http/abortable-request';

export type ScriptSourceSpec = { name: string; code: string; baseUrl: string; sourceUrl?: string; localBundle?: NonNullable<PluginRule['scriptSource']>['localBundle'] };
export type ScriptRuntimeSession = ScriptPoolHandle & {
  call(method: string, args: unknown[], signal?: AbortSignal): Promise<unknown>;
};

/** Caller supplies a fully initialized and independently owned Worker. This
 * factory does not grant a network policy or mount a WebView by itself. */
export function createScriptRuntime(
  open: (source: ScriptSourceSpec, signal: AbortSignal) => Promise<ScriptRuntimeSession>,
  capacity = 4,
): { driver: ScriptDriverFactory; dispose(): void } {
  const pool = new ScriptSessionPool<ScriptRuntimeSession>(
    (key, signal) => open(JSON.parse(key) as ScriptSourceSpec, signal), capacity,
  );
  // A Worker can execute only one call at a time. Queue outside the Worker:
  // aborting its active call must not reject unrelated calls waiting behind it.
  const tails = new Map<string, Promise<void>>();
  const run = async <T>(key: string, work: () => Promise<T>, signal?: AbortSignal): Promise<T> => {
    if (signal?.aborted) throw signal.reason ?? Error('脚本执行已取消');
    const releaseReservation = pool.retain(key);
    const previous = tails.get(key) ?? Promise.resolve();
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const tail = previous.then(() => gate);
    tails.set(key, tail);
    // A cancelled waiter releases its own gate early, but the tail remains
    // linked to its predecessor so later calls cannot overtake active work.
    void tail.then(() => { if (tails.get(key) === tail) tails.delete(key); });
    try {
      if (signal) await abortableRequest(() => previous, signal);
      else await previous;
      if (signal?.aborted) throw signal.reason ?? Error('脚本执行已取消');
      return await work();
    } finally {
      release();
      releaseReservation();
    }
  };
  const driver: ScriptDriverFactory = async (rule: PluginRule, signal?: AbortSignal) => {
    if (signal?.aborted) throw signal.reason ?? Error('脚本执行已取消');
    if (rule.scriptSource?.format !== 'drpy3' || !rule.scriptSource.code)
      throw Error('无效的 JavaScript 规则');
    // Code participates in identity so replacing a rule never uses stale state.
    const localBundle = rule.scriptSource.localBundle;
    const key = JSON.stringify({ name:rule.name, code:rule.scriptSource.code, baseUrl:rule.baseUrl,
      sourceUrl:localBundle ? localScriptUrl(localBundle.entry) : rule.scriptSource.sourceUrl, localBundle });
    const call = (method: string, args: unknown[], operationSignal?: AbortSignal) =>
      run(key, () => pool.run(key, session => session.call(method, args, operationSignal), operationSignal), operationSignal);
    const source: DrpySource = {
      search: (word, quick, page, operationSignal) => call('search', [word, quick, page], operationSignal),
      detail: (id, operationSignal) => call('detail', [id], operationSignal),
      play: (flag, id, flags, operationSignal) => call('play', [flag, id, flags], operationSignal),
      proxy: (params, operationSignal) => call('proxy', [params], operationSignal),
    };
    return new DrpySourceDriver(rule.name, source);
  };
  return { driver, dispose: () => pool.dispose() };
}
