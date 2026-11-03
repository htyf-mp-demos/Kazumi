import { useThemeColors } from '@/theme/colors';
/**
 * React Context 层：将 Headless WebView 嗅探器注入 RuleEngine。
 *
 * VideoSnifferHost 以 1×1 透明 View 挂载在 Provider 底部，
 * 仅在 resolve 视频时才真正加载 WebView，避免启动时 native 模块开销。
 */
import React, {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  type PropsWithChildren,
} from 'react';
import { createRuleEngine, type RuleEngine } from './engine/rule-engine';
import { VideoSnifferHost, type VideoSnifferHostRef } from './webview';
import type { VideoSniffer } from './webview/video-sniffer-types';
import { VideoSnifferLeaseGroup } from './webview/video-sniffer-lease';
import { DownloadResolverHost } from './DownloadResolverHost';
import { SourceCaptchaWebViewHost } from './captcha/SourceCaptchaWebViewHost';
import { ScriptRuntimeHost, type ScriptRuntimeConfig } from './script/ScriptRuntimeHost';
import type { ScriptDriverFactory } from './engine/rule-engine';
export type CollectorContextValue = {
  /** 由 VideoSnifferHost 在 mount 时调用，注册嗅探器实例；传 null 表示卸载 */
  bindSniffer: (sniffer: VideoSniffer | null) => void;
  /** 基于当前已绑定的嗅探器创建 RuleEngine；未绑定时 resolveVideo 不可用 */
  getRuleEngine: () => RuleEngine;
};
const CollectorContext = createContext<CollectorContextValue | null>(null);
export function CollectorProvider({ children, scriptRuntime }: PropsWithChildren<{ scriptRuntime?: ScriptRuntimeConfig }>) {
  useThemeColors();
  const snifferRef = useRef<VideoSniffer | null>(null);
  const leases = useRef(new VideoSnifferLeaseGroup());
  const scriptRef = useRef<{ driver: ScriptDriverFactory }>(null);
  const bindSniffer = useCallback((sniffer: VideoSniffer | null) => {
    snifferRef.current = sniffer;
  }, []);
  const scriptDriver = useCallback<ScriptDriverFactory>((rule, signal) => {
    if (!scriptRef.current) return Promise.reject(Error('JavaScript 规则执行器尚不可用'));
    return scriptRef.current.driver(rule, signal);
  }, []);
  const getRuleEngine = useCallback(
    () => createRuleEngine(
      snifferRef.current ? leases.current.lease(snifferRef.current) : undefined,
      scriptRuntime ? scriptDriver : undefined,
    ),
    [scriptRuntime, scriptDriver],
  );
  const value = useMemo<CollectorContextValue>(
    () => ({ bindSniffer, getRuleEngine }),
    [bindSniffer, getRuleEngine],
  );
  return (
    <CollectorContext.Provider value={value}>
      {children}
      <VideoSnifferHost ref={bindSniffer as React.Ref<VideoSnifferHostRef>} />
      <DownloadResolverHost scriptDriver={scriptRuntime ? scriptDriver : undefined} />
      <SourceCaptchaWebViewHost />
      {scriptRuntime ? <ScriptRuntimeHost ref={scriptRef} config={scriptRuntime} /> : null}
    </CollectorContext.Provider>
  );
}
/** 必须在 CollectorProvider 子树内使用 */
export function useCollector(): CollectorContextValue {
  const context = useContext(CollectorContext);
  if (!context) {
    throw new Error('useCollector must be used within CollectorProvider');
  }
  return context;
}
