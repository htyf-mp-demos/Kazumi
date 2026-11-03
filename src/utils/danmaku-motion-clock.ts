import type { DanmakuRuntime, DanmakuRuntimeOptions } from './danmaku-runtime';
/** Integrate the old state up to an event boundary before adopting new state.
 * This is a monotonic logical clock; native ticker/frame acceptance is separate. */
export class DanmakuMotionClock {
  constructor(
    private engine: DanmakuRuntime,
    private at: number,
    private playing: boolean,
    private options: DanmakuRuntimeOptions,
  ) {}
  sync(at: number, playing: boolean, options: DanmakuRuntimeOptions) {
    this.engine.advance(Math.max(0, at - this.at), this.playing, this.options);
    this.at = at;
    this.playing = playing;
    this.options = options;
  }
}
export const danmakuMotionNow = () =>
  Math.trunc(globalThis.performance?.now() ?? Date.now());
