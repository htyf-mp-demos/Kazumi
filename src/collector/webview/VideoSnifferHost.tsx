import { useThemeColors } from '@/theme/colors';
import { AppText as Text } from '@/components/AppText';
/**
 * Headless WebView 视频嗅探宿主。
 *
 * 对应 Kazumi `lib/webview/video` 系列实现：
 * - 现代模式：按原版移动端时机拦截 XHR/Response 并监听 video 标签
 * - Legacy 模式：监听 iframe src，RN 侧 decodeVideoSource 解码
 *
 * 默认以 1×1 透明 View 挂载；resolve({ debug: true }) 时全屏显示 WebView 便于调试。
 * 通过 useImperativeHandle 暴露 VideoSniffer 接口给 CollectorProvider。
 */
import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import WebView, { type WebViewMessageEvent } from 'react-native-webview';
import { DEFAULT_RESOLVE_TIMEOUT_MS } from '../constants';
import {
  VideoSourceCancelledError,
  VideoSourceNotFoundError,
  VideoSourceTimeoutError,
} from '../models/errors';
import type { ResolveVideoOptions, VideoSource } from '../models/video-source';
import {
  isEligibleLegacyVideoSource,
  legacyVideoSourceCandidate,
} from './decode-video-source';
import {
  buildLegacyOnLoadStopScript,
  buildLegacyOnLoadStartScript,
  buildModernOnLoadStartScript,
  buildModernOnLoadStopScript,
  parseSnifferMessage,
} from './sniffer-scripts';
import type { VideoSniffer } from './video-sniffer-types';
import { copyToClipboard } from '../utils';
import { getRandomUserAgent } from '../http/headers';
// The Apple controller blocks these document URLs using WK content rules.
// RN WebView exposes navigation decisions, but not image/script content rules.
const appleBlockedDocument = /^https?:\/\/.+?(?:googleads|googlesyndication\.com|prestrain\.html|prestrain%2Ehtml|adtrafficquality)/i;
// This exact asset is the provider's three-second “视频加载失败” placeholder,
// observed across multiple episodes. Do not reject other files by duration or
// by storage domain: either can also belong to legitimate media.
const providerFailureVideo = /^https?:\/\/kjjsaas-sh\.oss-cn-shanghai\.aliyuncs\.com\/u\/3401405881\/20240818-936952-fc31b16575e80a7562cdb1f81a39c6b0\.mp4(?:[?#]|$)/;
/** 进行中的嗅探任务状态（VideoSnifferHost 内部使用） */
type PendingResolve = {
  owner: number;
  onLog?: (line: string) => void;
  /** 传给 VideoSource.offset 的播放位置（秒） */
  offset: number;
  /** 是否使用 Legacy iframe 嗅探模式 */
  useLegacyParser: boolean;
  /** Only the session selected for this page, never a previous resolve. */
  pageSession?: ResolveVideoOptions['pageSession'];
  /** 嗅探成功时 resolve 的 Promise 回调 */
  resolve: (value: VideoSource) => void;
  /** 超时/取消/加载失败时 reject 的 Promise 回调 */
  reject: (error: Error) => void;
  /** 超时定时器 ID */
  timeoutId: ReturnType<typeof setTimeout>;
};
/** VideoSnifferHost 通过 ref 暴露的接口，等价于 VideoSniffer */
export type VideoSnifferHostRef = VideoSniffer;
type VideoSnifferHostProps = {
  /** 为 false 时不挂载 WebView，避免启动时 native 模块闪退 */
  active?: boolean;
};
export const VideoSnifferHost = forwardRef<
  VideoSnifferHostRef,
  VideoSnifferHostProps
>(function VideoSnifferHost({ active = false }, ref) {
  useThemeColors();
  const styles = useStyles();
  const scriptPlatform = Platform.OS === 'android' ? 'android' : 'ios';
  const pendingRef = useRef<PendingResolve | null>(null);
  const disposedRef = useRef(false);
  const requestOwner = useRef(0);
  const [mounted, setMounted] = useState(false);
  const [page, setPage] = useState<{ owner: number; url: string } | null>(null);
  const currentUrl = page?.url;
  const renderOwner = page?.owner;
  // Flutter 在 controller.init() 时取一次 UA。RN 每集重建 WebView 时沿用
  // 同一 controller 的值；规则 UA 仅交给媒体播放器，不能覆盖播放页指纹。
  const userAgentRef = useRef<string | undefined>(undefined);
  const [debugVisible, setDebugVisible] = useState(false);
  useEffect(() => {
    if (active) {
      setMounted(true);
    }
  }, [active]);
  const finishPending = useCallback(
    (url: string, headers?: Record<string, string>, format?: 'hls') => {
      const pending = pendingRef.current;
      if (!pending) {
        return;
      }
      clearTimeout(pending.timeoutId);
      pendingRef.current = null;
      setPage(null);
      setDebugVisible(false);
      pending.resolve({
        url,
        offset: pending.offset,
        type: 'online',
        headers,
        ...(format === 'hls' ? { format } : {}),
      });
    },
    [],
  );
  const rejectPending = useCallback((error: Error) => {
    const pending = pendingRef.current;
    if (!pending) {
      return;
    }
    clearTimeout(pending.timeoutId);
    pendingRef.current = null;
    setPage(null);
    setDebugVisible(false);
    pending.reject(error);
  }, []);
  /** Legacy 保持原版行为；现代模式跳过 WebView 内部临时地址。 */
  const handleCandidate = useCallback(
    (rawUrl: string, legacy: boolean, headers?: Record<string, string>, format?: 'hls') => {
      const pending = pendingRef.current;
      if (!pending || !rawUrl) {
        console.log('[VideoSniffer][candidate][ignored:no-pending]', {
          legacy,
          rawUrl,
        });
        return;
      }
      const rejectFailureVideo = (url: string) => {
        if (!providerFailureVideo.test(url)) return false;
        const message = '片源返回视频加载失败提示，请重试或切换片源';
        pending.onLog?.(message);
        if (pendingRef.current?.owner === pending.owner) {
          rejectPending(new VideoSourceNotFoundError(message));
        }
        return true;
      };
      if (legacy) {
        const decoded = legacyVideoSourceCandidate(rawUrl);
        console.log('[VideoSniffer][candidate][legacy]', {
          rawUrl,
          decoded,
        });
        if (decoded !== null) {
          if (rejectFailureVideo(decoded)) return;
          console.log('[VideoSniffer][candidate][accepted]', decoded);
          pending.onLog?.(`Loading video source ${decoded}`);
          if (pendingRef.current?.owner === pending.owner) {
            finishPending(decoded, headers);
          }
        } else {
          console.log('[VideoSniffer][candidate][ignored:decode-unchanged]', {
            rawUrl,
            decoded,
          });
        }
        return;
      }
      if (/^\s*(?:blob|data):/i.test(rawUrl)) {
        console.log('[VideoSniffer][candidate][ignored:transient-url]');
        return;
      }
      if (rawUrl.includes('http')) {
        if (rejectFailureVideo(rawUrl)) return;
        console.log('[VideoSniffer][candidate][accepted]', rawUrl);
        pending.onLog?.(`Loading video source: ${rawUrl}`);
        if (pendingRef.current?.owner === pending.owner) {
          finishPending(rawUrl, headers, format);
        }
      } else {
        console.log('[VideoSniffer][candidate][ignored:invalid]', rawUrl);
      }
    },
    [finishPending, rejectPending],
  );
  const onMessage = useCallback(
    (event: WebViewMessageEvent) => {
      const message = parseSnifferMessage(event.nativeEvent.data);
      if (!message) {
        console.warn(
          '[VideoSniffer][message][ignored:malformed]',
          event.nativeEvent.data,
        );
        return;
      }
      if (message.type === 'log') {
        if (!message.payload.includes('about:blank')) {
          pendingRef.current?.onLog?.(message.payload);
        }
        console.log('[VideoSniffer][webview]', message.payload);
      } else if (message.type === 'video') {
        const pending = pendingRef.current;
        if (!pending || pending.useLegacyParser) return;
        pending.onLog?.(`Callback received: ${message.payload}`);
        if (pendingRef.current?.owner !== pending.owner) return;
        console.log('[VideoSniffer][message][video]', message.payload);
        handleCandidate(message.payload, false, message.headers, message.format === 'hls' ? 'hls' : undefined);
      } else if (message.type === 'legacy') {
        const pending = pendingRef.current;
        if (!pending?.useLegacyParser) return;
        pending.onLog?.(`Callback received: ${message.payload}`);
        if (pendingRef.current?.owner !== pending.owner) return;
        pending.onLog?.(
          'If there is audio but no video, please report it to the rule developer.',
        );
        if (pendingRef.current?.owner !== pending.owner) return;
        if (isEligibleLegacyVideoSource(message.payload)) {
          pending.onLog?.(`Parsing video source ${message.payload}`);
          if (pendingRef.current?.owner !== pending.owner) return;
        }
        console.log('[VideoSniffer][message][legacy]', message.payload);
        handleCandidate(message.payload, true);
      }
    },
    [handleCandidate],
  );
  const cancel = useCallback(() => {
    if (!pendingRef.current) {
      return;
    }
    rejectPending(new VideoSourceCancelledError());
  }, [rejectPending]);
  const copyUrl = useCallback(() => {
    if (!currentUrl) {
      return;
    }
    copyToClipboard(currentUrl);
  }, [currentUrl]);
  const closeDebug = useCallback(() => {
    setDebugVisible(false);
  }, []);
  /** 加载播放页并嗅探 m3u8/mp4；新 resolve 会 cancel 前一个进行中的任务 */
  const resolve = useCallback(
    (
      episodeUrl: string,
      options: ResolveVideoOptions = {},
    ): Promise<VideoSource> => {
      if (disposedRef.current) {
        return Promise.reject(new VideoSourceCancelledError());
      }
      setMounted(true);
      const useLegacyParser = options.useLegacyParser ?? false;
      const offset = options.offset ?? 0;
      const timeoutMs = options.timeoutMs ?? DEFAULT_RESOLVE_TIMEOUT_MS;
      if (userAgentRef.current === undefined) {
        userAgentRef.current = getRandomUserAgent();
      }
      setDebugVisible(options.debug ?? false);
      return new Promise<VideoSource>((resolvePromise, rejectPromise) => {
        if (pendingRef.current) {
          clearTimeout(pendingRef.current.timeoutId);
          pendingRef.current.reject(new VideoSourceCancelledError());
          pendingRef.current = null;
        }
        const owner = ++requestOwner.current;
        const timeoutId = setTimeout(() => {
          // clearTimeout 无法撤回已出队的回调。与原版 request.throwIfNotCurrent
          // 相同，只允许该请求的定时器结束自身，不能误伤后续选集或重试。
          if (pendingRef.current?.owner === owner) {
            rejectPending(new VideoSourceTimeoutError(timeoutMs));
          }
        }, timeoutMs);
        pendingRef.current = {
          owner,
          onLog: options.onLog,
          offset,
          useLegacyParser,
          pageSession: options.pageSession,
          resolve: resolvePromise,
          reject: rejectPromise,
          timeoutId,
        };
        // Commit the URL and its request owner together. Intermediate renders
        // must never attach the previous request's session to a new URL.
        setPage({ owner, url: episodeUrl });
      });
    },
    [rejectPending],
  );
  useImperativeHandle(
    ref,
    () => ({
      resolve,
      cancel,
    }),
    [cancel, resolve],
  );
  useEffect(() => {
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      const pending = pendingRef.current;
      pendingRef.current = null;
      if (pending) {
        clearTimeout(pending.timeoutId);
        pending.reject(new VideoSourceCancelledError());
      }
    };
  }, []);
  if (!mounted || !currentUrl || pendingRef.current?.owner !== renderOwner) {
    return null;
  }
  const ownsRenderedRequest = () => pendingRef.current?.owner === renderOwner;
  return (
    <View
      style={debugVisible ? styles.hostDebug : styles.host}
      pointerEvents={debugVisible ? 'auto' : 'none'}
    >
      {debugVisible ? (
        <View style={styles.debugBar}>
          <Text style={styles.debugUrl} numberOfLines={1}>
            {currentUrl}
          </Text>
          <Pressable style={styles.closeBtn} onPress={copyUrl}>
            <Text style={styles.closeBtnText}>复制</Text>
          </Pressable>
          <Pressable style={styles.closeBtn} onPress={closeDebug}>
            <Text style={styles.closeBtnText}>关闭</Text>
          </Pressable>
        </View>
      ) : null}
      <WebView
        key={renderOwner}
        source={{
          uri: currentUrl,
          ...(pendingRef.current?.pageSession?.cookie
            ? { headers: { Cookie: pendingRef.current.pageSession.cookie } }
            : {}),
        }}
        userAgent={
          pendingRef.current?.pageSession?.userAgent || userAgentRef.current
        }
        onMessage={event => {
          if (ownsRenderedRequest()) onMessage(event);
        }}
        javaScriptEnabled
        domStorageEnabled
        injectedJavaScriptBeforeContentLoaded={
          pendingRef.current
            ? pendingRef.current.useLegacyParser
              ? buildLegacyOnLoadStartScript(scriptPlatform)
              : buildModernOnLoadStartScript(scriptPlatform)
            : undefined
        }
        injectedJavaScript={
          pendingRef.current?.useLegacyParser
            ? buildLegacyOnLoadStopScript(scriptPlatform)
            : buildModernOnLoadStopScript(scriptPlatform)
        }
        injectedJavaScriptBeforeContentLoadedForMainFrameOnly={
          scriptPlatform === 'android'
        }
        injectedJavaScriptForMainFrameOnly={scriptPlatform === 'android'}
        cacheEnabled={false}
        mediaPlaybackRequiresUserAction
        allowsInlineMediaPlayback
        sharedCookiesEnabled
        originWhitelist={['*']}
        onShouldStartLoadWithRequest={request =>
          ownsRenderedRequest() &&
          !(Platform.OS === 'ios' && appleBlockedDocument.test(request.url))
        }
        onLoadStart={event => {
          if (!ownsRenderedRequest()) return;
          console.log(
            '[VideoSniffer][webview][load-start]',
            event.nativeEvent.url,
          );
          const pending = pendingRef.current;
          if (!pending) {
            console.log('[VideoSniffer][webview][load-start][no-pending]');
            return;
          }
          pending.onLog?.(`started loading: ${event.nativeEvent.url}`);
        }}
        onLoadEnd={event => {
          if (!ownsRenderedRequest()) return;
          console.log(
            '[VideoSniffer][webview][load-end]',
            event.nativeEvent.url,
          );
          const pending = pendingRef.current;
          if (!pending) {
            console.log('[VideoSniffer][webview][load-end][no-pending]');
            return;
          }
          pending.onLog?.(`loading completed: ${event.nativeEvent.url}`);
        }}
        onError={event => {
          if (!ownsRenderedRequest()) return;
          console.warn(
            '[VideoSniffer][webview][load-error]',
            event.nativeEvent,
          );
        }}
        onHttpError={event => {
          if (!ownsRenderedRequest()) return;
          console.warn(
            '[VideoSniffer][webview][http-error]',
            event.nativeEvent,
          );
        }}
        style={debugVisible ? styles.webviewDebug : styles.webview}
      />
    </View>
  );
});
const useStyles = () =>
  StyleSheet.create({
    host: {
      position: 'absolute',
      width: 1,
      height: 1,
      opacity: 0,
      overflow: 'hidden',
    },
    hostDebug: {
      // ...StyleSheet.absoluteFill,
      bottom: 0,
      height: '50%',
      zIndex: 9999,
      backgroundColor: '#000',
    },
    debugBar: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      paddingHorizontal: 12,
      paddingVertical: 8,
      backgroundColor: '#1a1a1a',
    },
    debugUrl: {
      flex: 1,
      color: '#aaa',
      fontSize: 12,
    },
    closeBtn: {
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 6,
      backgroundColor: '#333',
    },
    closeBtnText: {
      color: '#fff',
      fontSize: 14,
    },
    webview: {
      width: 360,
      height: 640,
    },
    webviewDebug: {
      flex: 1,
    },
  });
