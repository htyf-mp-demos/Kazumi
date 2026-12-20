import type { SourceCanvasContent } from './source-danmaku-composer';
import { useSettingsStore, type AppSettings } from '@/stores/settings-store';

export type PlayerDanmakuOptions = {
  fontSize: number;
  fontWeight: number;
  area: number;
  duration: number;
  opacity: number;
  lineHeight: number;
  strokeWidth: number;
  massiveMode: boolean;
  hideTop: boolean;
  hideBottom: boolean;
  hideScroll: boolean;
  safeArea: boolean;
  staticDuration: number;
};
/** The source PlayerItem fields and DanmakuScreen option have separate lifetimes
 * from persisted defaults. Only explicit canvas commands update this object. */
export class PlayerDanmakuCanvas {
  readonly initial: Readonly<{
    enabled: boolean;
    color: boolean;
    bili: boolean;
    gamer: boolean;
    dandan: boolean;
    system: boolean;
  }>;
  private state: {
    option: PlayerDanmakuOptions;
    generation: number;
    revision: number;
  };
  private listeners = new Set<() => void>();
  private disposed = false;
  private rate = 1;
  private positionHandler?: (position: number, rate: number, playing: boolean, reset: boolean) => void;
  private admission: ((content: SourceCanvasContent) => void) | undefined;
  constructor(
    settings: AppSettings,
    private owner: () => boolean = () => true,
    private playback?: () => {
      positionMs: number;
      playing: boolean;
      buffering: boolean;
    },
  ) {
    this.initial = Object.freeze({
      enabled: settings.danmakuEnabledByDefault,
      color: settings.danmakuColor,
      bili: settings.danmakuBiliBiliSource,
      gamer: settings.danmakuGamerSource,
      dandan: settings.danmakuDanDanSource,
      system: settings.useSystemFont,
    });
    this.state = {
      option: {
        fontSize: settings.danmakuFontSize,
        fontWeight: settings.danmakuFontWeight,
        area: settings.danmakuArea,
        duration: settings.danmakuDuration,
        opacity: settings.danmakuOpacity,
        lineHeight: settings.danmakuLineHeight,
        strokeWidth: settings.danmakuBorder ? settings.danmakuBorderSize : 0,
        massiveMode: settings.danmakuMassive,
        hideTop: !settings.danmakuTop,
        hideBottom: !settings.danmakuBottom,
        hideScroll: !settings.danmakuScroll,
        safeArea: true,
        staticDuration: 5,
      },
      generation: 0,
      revision: 0,
    };
  }
  isCurrent = () => !this.disposed && this.owner();
  getSnapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  readPlayback() {
    return this.isCurrent() ? this.playback?.() : undefined;
  }
  attachPosition(handler: NonNullable<PlayerDanmakuCanvas['positionHandler']>) {
    this.positionHandler = handler;
    return () => {
      if (this.positionHandler === handler) this.positionHandler = undefined;
    };
  }
  updatePosition(position: number, rate: number, playing: boolean, reset = false) {
    if (this.isCurrent()) this.positionHandler?.(position, rate, playing, reset);
  }
  /** Current screen's immediate addDanmaku command; never enters timed data. */
  attachAdmission(handler: (content: SourceCanvasContent) => void) {
    this.admission = handler;
    return () => {
      if (this.admission === handler) this.admission = undefined;
    };
  }
  addDanmaku(content: SourceCanvasContent) {
    if (!this.isCurrent() || !this.admission) return false;
    this.admission({ ...content });
    return true;
  }
  updateOption(patch: Partial<PlayerDanmakuOptions>) {
    if (!this.isCurrent()) return false;
    this.state = {
      ...this.state,
      option: { ...this.state.option, ...patch },
      revision: this.state.revision + 1,
    };
    this.listeners.forEach(listener => listener());
    return true;
  }
  updateSpeed(rate = this.rate) {
    if (!this.isCurrent()) return false;
    this.rate = rate;
    const s = useSettingsStore.getState().settings;
    return this.updateOption({
      duration: s.danmakuFollowSpeed
        ? s.danmakuDuration / rate
        : s.danmakuDuration,
    });
  }
  invalidate() {
    if (!this.isCurrent()) return;
    this.state = {
      ...this.state,
      generation: this.state.generation + 1,
      revision: this.state.revision + 1,
    };
    this.listeners.forEach(listener => listener());
  }
  dispose() {
    this.disposed = true;
    this.listeners.clear();
    this.admission = undefined;
    this.positionHandler = undefined;
  }
}
