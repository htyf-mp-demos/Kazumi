import React, { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { ScriptDriverFactory } from '../engine/rule-engine';
import { buildDrpy3Bootstrap, type Drpy3Distribution } from './drpy3-bootstrap';
import { ScriptWorkerHost } from './ScriptWorkerHost';
import { ScriptWorkerSession, type ScriptHostRequest } from './script-worker-session';
import { createScriptRuntime, type ScriptRuntimeSession, type ScriptSourceSpec } from './script-runtime';
import { abortableRequest } from '../http/abortable-request';
import type { ScriptRuleStore } from './script-rule-store';
import { resolveDrpy3DynamicModule, resolveDrpy3Modules } from './drpy3-module-graph';
import { createLocalScriptRequest } from './local-script-bundle';

export type ScriptRuntimeConfig = {
  distribution: Drpy3Distribution | ((signal: AbortSignal) => Promise<Drpy3Distribution>);
  requestForSource(source: ScriptSourceSpec): ScriptHostRequest;
  storeForSource?(source: ScriptSourceSpec): ScriptRuleStore;
  maxSessions?: number;
  timeoutMs?: number;
};
type Slot = {
  id: number;
  request: ScriptHostRequest;
  bind: (session: ScriptWorkerSession | null) => void;
};

/** Optional runtime mount. Its caller supplies the engine and network policy;
 * it is not by itself an isolation boundary for untrusted rule code. */
export const ScriptRuntimeHost = forwardRef<{ driver: ScriptDriverFactory }, { config: ScriptRuntimeConfig }>(
  function ScriptRuntimeHost({ config }, ref) {
    const currentConfig = useRef(config);
    currentConfig.current = config;
    const alive = useRef(true), nextId = useRef(0);
    const [slots, setSlots] = useState<Slot[]>([]);
    const runtime = useRef<ReturnType<typeof createScriptRuntime> | null>(null);
    if (!runtime.current) {
      const remove = (id: number) => {
        if (alive.current) setSlots(values => values.filter(value => value.id !== id));
      };
      const open = async (source: ScriptSourceSpec, signal: AbortSignal): Promise<ScriptRuntimeSession> => {
        if (signal.aborted) throw signal.reason ?? Error('脚本执行已取消');
        const settings = currentConfig.current;
        // Local bundles and self-contained rules can run without the native
        // remote client. Resolve it only when a request actually needs it;
        // failed resolution is not cached, so a later attempt can retry.
        let remoteClient: ScriptHostRequest | undefined;
        const remote: ScriptHostRequest = (operation, args, requestSignal) => {
          if (requestSignal.aborted) throw Error('脚本执行已取消');
          remoteClient ??= settings.requestForSource(source);
          return remoteClient(operation, args, requestSignal);
        };
        const network = source.localBundle ? createLocalScriptRequest(source.localBundle, remote) : remote;
        const workerNetwork = source.localBundle ? createLocalScriptRequest(source.localBundle, remote, true) : remote;
        const store = settings.storeForSource?.(source);
        const request: ScriptHostRequest = (operation, args, requestSignal) => {
          if (operation === 'module') {
            if (!args || typeof args !== 'object' || Array.isArray(args) || !('parent' in args) || !('specifier' in args))
              throw Error('规则模块请求无效');
            return resolveDrpy3DynamicModule(source, args.parent, args.specifier, network, requestSignal);
          }
          if (operation !== 'store' || !store) return workerNetwork(operation, args, requestSignal);
          if (requestSignal.aborted) throw Error('脚本执行已取消');
          if (!args || typeof args !== 'object' || Array.isArray(args) || !('action' in args))
            throw Error('规则存储操作无效');
          if (args.action === 'load') return Promise.resolve(store.load());
          if (args.action === 'commit' && 'changes' in args) {
            store.commit(args.changes);
            return Promise.resolve(null);
          }
          throw Error('规则存储操作无效');
        };
        const configured = settings.distribution;
        const distribution = typeof configured === 'function'
          ? await abortableRequest(() => configured(signal), signal)
          : configured;
        if (!alive.current || signal.aborted) throw signal.reason ?? Error('脚本执行已取消');
        const graph = await resolveDrpy3Modules(source, network, signal);
        if (!alive.current || signal.aborted) throw signal.reason ?? Error('脚本执行已取消');
        const code = buildDrpy3Bootstrap(distribution, source.code, source.name, source.sourceUrl, Boolean(store), graph);
        const id = ++nextId.current;
        let session: ScriptWorkerSession | undefined;
        try {
          session = await new Promise<ScriptWorkerSession>((resolve, reject) => {
            let settled = false;
            const cancel = () => {
              if (settled) return;
              settled = true;
              signal.removeEventListener('abort', cancel);
              remove(id);
              reject(signal.reason ?? Error('脚本执行已取消'));
            };
            const slot: Slot = {
              id, request,
              bind: value => {
                if (!value || settled) return;
                settled = true;
                signal.removeEventListener('abort', cancel);
                resolve(value);
              },
            };
            signal.addEventListener('abort', cancel, { once:true });
            if (signal.aborted) { cancel(); return; }
            setSlots(values => [...values, slot]);
          });
          await session.load(code, signal);
          if (signal.aborted) throw signal.reason ?? Error('脚本执行已取消');
          const worker = session;
          let disposed = false;
          return {
            get closed() { return worker.isClosed; },
            call: (method, args, operationSignal) => worker.call(method, args, operationSignal),
            dispose: () => {
              if (disposed) return;
              disposed = true;
              worker.dispose();
              remove(id);
            },
          };
        } catch (error) {
          session?.dispose();
          remove(id);
          throw error;
        }
      };
      runtime.current = createScriptRuntime(open, config.maxSessions);
    }
    const active = runtime.current;
    const lifetime = useRef(0);
    useImperativeHandle(ref, () => ({ driver:active.driver }), [active]);
    useEffect(() => {
      alive.current = true;
      const generation = ++lifetime.current;
      return () => {
        alive.current = false;
        void Promise.resolve().then(() => {
          // The current generation is intentionally read after cleanup.
          // eslint-disable-next-line react-hooks/exhaustive-deps
          if (lifetime.current === generation) active.dispose();
        });
      };
    }, [active]);
    return <>{slots.map(slot => <ScriptWorkerHost key={slot.id} ref={slot.bind}
      onHostRequest={slot.request} timeoutMs={config.timeoutMs} />)}</>;
  },
);
