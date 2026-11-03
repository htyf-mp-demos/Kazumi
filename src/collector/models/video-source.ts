/**
 * 视频源类型。
 * - `online`：WebView 嗅探得到的在线流地址
 * - `cached`：本地缓存（预留，当前未使用）
 */
export type VideoSourceType = 'online' | 'cached';

/** WebView 嗅探到的可播放地址，对应 Kazumi 播放器入参 */
export type VideoSource = {
  /** m3u8 / mp4 等可直接交给播放器的 URL */
  url: string;
  headers?: Record<string, string>;
  /** 明确识别为 HLS 时传给原生播放器，其他地址沿用自动检测。 */
  format?: 'hls';
  /** 恢复播放的位置，单位为秒；对应原版 VideoParserEvent.offset。 */
  offset: number;
  /** 视频源类型，嗅探结果固定为 `online` */
  type: VideoSourceType;
};

/** 传给 VideoSniffer.resolve 的可选参数，未指定时使用规则默认值 */
export type ResolveVideoOptions = {
  /** Script sources require the original road and episode identity, not a URL. */
  scriptSelection?: {
    roads: import('./road').Road[];
    roadIndex: number;
    episodeIndex: number;
    candidateIndex?: number;
  };
  signal?: AbortSignal;
  /** 覆盖规则的 useLegacyParser，决定 iframe / 现代嗅探模式 */
  useLegacyParser?: boolean;
  /** 恢复播放的位置，单位为秒，默认 0 */
  offset?: number;
  /** 嗅探超时毫秒数，默认 DEFAULT_RESOLVE_TIMEOUT_MS */
  timeoutMs?: number;
  /** 覆盖返回的媒体 Referer；WebView 加载播放页时不显式附加此头。 */
  referer?: string;
  /**
   * @deprecated 兼容旧调用的字段，嗅探忽略此值。WebView 在控制器首次使用时
   * 随机选择 UA 并沿用；规则的 userAgent 由 RuleEngine 放入媒体请求头。
   * 已验证页面会话可为对应页面提供其验证时的 UA。
   */
  userAgent?: string;
  /** RuleEngine-only verified session for the initial playback page request. */
  pageSession?: { cookie: string; userAgent?: string };
  /** 为 true 时显示 WebView 便于调试嗅探过程，默认隐藏 */
  debug?: boolean;
  /** Actual resolver messages, scoped to this request; never global app logs. */
  onLog?: (line: string) => void;
};
