import { useEffect, useRef } from 'react';
import { createRuleEngine } from './engine/rule-engine';
import type { ScriptDriverFactory } from './engine/rule-engine';
import { VideoSnifferHost } from './webview';
import type { VideoSniffer } from './webview/video-sniffer-types';
import {
  configureDownloadRuleProvider,
  downloadRuleHeaders,
} from '@/services/download-rule-policy';
import {
  configureDownloadResolver,
  pauseDownload,
} from '@/services/download-manager';
import { usePluginStore } from '@/stores/plugin-store';
/** Dedicated Source-style leases: downloads never borrow the playback WebView. */
export function DownloadResolverHost({ scriptDriver }: { scriptDriver?: ScriptDriverFactory } = {}) {
  const refs = useRef(new Map<number, VideoSniffer>()),
    leased = useRef(new Set<number>()),
    cancellations = useRef(new Map<number, () => void>()),
    callbacks = useRef(
      Array.from(
        { length: 5 },
        (_, index) => (sniffer: VideoSniffer | null) => {
          if (sniffer) refs.current.set(index, sniffer);
          else refs.current.delete(index);
        },
      ),
    );
  useEffect(() => {
    const hosts = refs.current,
      active = leased.current,
      cancelLeases = cancellations.current;
    configureDownloadRuleProvider(name =>
      usePluginStore.getState().installedRules.find(rule => rule.name === name),
    );
    configureDownloadResolver(async (task, signal) => {
      if (signal.aborted) throw Error('已暂停');
      const rule = usePluginStore
        .getState()
        .installedRules.find(item => item.name === task.pluginName);
      if (!rule) throw Error(`找不到插件 ${task.pluginName}`);
      const index = [...hosts.keys()].find(key => !active.has(key));
      if (index === undefined) throw Error('视频解析器繁忙，请稍后重试');
      const sniffer = hosts.get(index)!;
      active.add(index);
      let rejectCancellation!: (error: Error) => void;
      const cancelled = new Promise<never>((_resolve, reject) => {
        rejectCancellation = reject;
      });
      const cancel = () => {
        pauseDownload(task.id);
        sniffer.cancel();
        rejectCancellation(Error('已暂停'));
      };
      cancelLeases.set(index, cancel);
      signal.addEventListener('abort', cancel, { once: true });
      try {
        let scriptSelection;
        if (rule.scriptSource) {
          const flags = task.scriptPlayFlags, roadIndex = task.roadIndex, episode = task.episodePageUrl;
          if (!Array.isArray(flags) || !flags.length || !flags.every(flag => typeof flag === 'string') ||
              typeof roadIndex !== 'number' || !Number.isInteger(roadIndex) || roadIndex < 0 || roadIndex >= flags.length || !episode)
            throw Error('脚本下载缺少线路信息，请从播放页重新添加');
          scriptSelection = {
            roads: flags.map((playFlag, index) => ({
              name:playFlag, playFlag,
              data:index === roadIndex ? [episode] : [],
              identifier:index === roadIndex ? [task.episodeName] : [],
            })),
            roadIndex, episodeIndex:0,
          };
        }
        const source = await Promise.race([
          createRuleEngine(sniffer, scriptDriver).resolveVideo(rule, task.episodePageUrl!, {
            timeoutMs: 30000,
            ...(scriptSelection ? { scriptSelection, signal } : {}),
          }),
          cancelled,
        ]);
        // Keep rule headers as the durable fallback. Request-specific page
        // headers remain in memory and are scoped to the resolved origin.
        return {
          ...source,
          headers: downloadRuleHeaders(rule),
          transientHeaders: Object.fromEntries(
            Object.entries(source.headers ?? {}).filter(([name]) => {
              const key = name.toLowerCase();
              return (
                (rule.scriptSource || !(key === 'user-agent' && rule.userAgent)) &&
                (rule.scriptSource || !(key === 'referer' && rule.referer))
              );
            }),
          ),
          adBlocker: rule.adBlocker,
        };
      } finally {
        signal.removeEventListener('abort', cancel);
        active.delete(index);
        cancelLeases.delete(index);
      }
    });
    return () => {
      configureDownloadResolver();
      configureDownloadRuleProvider();
      for (const cancel of cancelLeases.values()) cancel();
    };
  }, [scriptDriver]);
  // Empty hosts return null; only the configured 1–5 active jobs create native WebViews.
  return (
    <>
      {callbacks.current.map((bind, index) => (
        <VideoSnifferHost key={index} ref={bind} />
      ))}
    </>
  );
}
