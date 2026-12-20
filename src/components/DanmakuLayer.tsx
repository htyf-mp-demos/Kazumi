import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import { Animated, Easing, PixelRatio, Text, View } from 'react-native';
import { sourceCanvasGlyphGeometry } from '@/utils/source-danmaku-glyph';
import {
  filterDanmaku,
  isDanmakuSourceEnabled,
  type DanmakuEntry,
} from '@/services/danmaku';
import { useSettingsStore, type AppSettings } from '@/stores/settings-store';
import { PlayerDanmakuCanvas } from '@/services/player-danmaku-canvas';
import {
  DanmakuMotionClock,
  danmakuMotionNow,
} from '@/utils/danmaku-motion-clock';
import { DanmakuRuntime, type LiveDanmaku } from '@/utils/danmaku-runtime';
import { sourceDanmakuSecond } from '@/utils/source-danmaku';
import { danmakuPlaybackMicroseconds } from '@/utils/source-danmaku-timeline';
import { SourceDanmakuPosition, sourceDanmakuBetween } from '@/utils/source-danmaku-position';
import { SourceDanmakuScheduler } from '@/utils/source-danmaku-scheduler';
import {
  FLUTTER_FONT_FAMILY,
  getFlutterFont,
  measureFlutterTextWidth,
} from '@/services/flutter-font';

/** Position-driven playback emission and an independent canvas movement clock. */
export function DanmakuLayer({
  entries,
  time,
  width,
  height,
  paused = false,
  buffering = false,
  isCurrent,
  getGeneration,
  rate = 1,
  seekGeneration = 0,
  useSystemFont,
  canvasClearGeneration = 0,
  fullscreenClearGeneration = 0,
  enabled = true,
  canvas,
  timerRunning = true,
  timerEpoch = 0,
  externalPeriodic = false,
}: {
  entries: DanmakuEntry[];
  time: number;
  width: number;
  height: number;
  paused?: boolean;
  buffering?: boolean;
  isCurrent?: () => boolean;
  getGeneration?: () => number;
  rate?: number;
  seekGeneration?: number;
  /** Cached by the owning PlayerItem initialization, not the canvas mount. */
  useSystemFont: boolean;
  canvasClearGeneration?: number;
  fullscreenClearGeneration?: number;
  enabled?: boolean;
  canvas?: PlayerDanmakuCanvas;
  timerRunning?: boolean;
  timerEpoch?: number;
  externalPeriodic?: boolean;
}) {
  const defaults = useSettingsStore(state => state.settings);
  const [fallbackCanvas] = useState(
    () => new PlayerDanmakuCanvas({ ...defaults, useSystemFont }),
  );
  const ownedCanvas = canvas ?? fallbackCanvas;
  const snapshot = useSyncExternalStore(
    ownedCanvas.subscribe,
    ownedCanvas.getSnapshot,
    ownedCanvas.getSnapshot,
  );
  const option = snapshot.option;
  const s: AppSettings = {
    ...defaults,
    useSystemFont: ownedCanvas.initial.system,
    danmakuFontSize: option.fontSize,
    danmakuFontWeight: option.fontWeight,
    danmakuArea: option.area,
    danmakuDuration: option.duration,
    danmakuOpacity: option.opacity,
    danmakuLineHeight: option.lineHeight,
    danmakuBorder: option.strokeWidth !== 0,
    danmakuBorderSize: option.strokeWidth,
    danmakuTop: !option.hideTop,
    danmakuBottom: !option.hideBottom,
    danmakuScroll: !option.hideScroll,
    danmakuMassive: option.massiveMode,
    danmakuFollowSpeed: false,
    danmakuColor: ownedCanvas.initial.color,
    danmakuBiliBiliSource: ownedCanvas.initial.bili,
    danmakuGamerSource: ownedCanvas.initial.gamer,
    danmakuDanDanSource: ownedCanvas.initial.dandan,
  };
  const fontSystem = ownedCanvas.initial.system;
  useLayoutEffect(() => {
    ownedCanvas.updateSpeed(rate);
  }, [ownedCanvas, rate]);
  const sorted = useMemo(() => [...entries].sort((a, b) => a.time - b.time), [entries]);
  const indexed = useMemo(() => {
    const map = new Map<string, DanmakuEntry[]>();
    for (const entry of entries) {
      const second = sourceDanmakuSecond(entry.time);
      const bucket = map.get(second) ?? [];
      if (!map.has(second)) map.set(second, bucket);
      bucket.push(entry);
    }
    return map;
  }, [entries]);
  // Each concrete Source canvas owns a distinct collection, even when its
  // options and generation number match the previous canvas.
  const runtime = useMemo(
    () => ({ canvas: ownedCanvas, engine: new DanmakuRuntime() }),
    [ownedCanvas],
  );
  const { engine } = runtime;
  const [active, setActive] = useState<LiveDanmaku[]>([]);
  const lineHeight = Math.max(1, s.danmakuFontSize * s.danmakuLineHeight);
  const rows = Math.max(
    0,
    Math.floor((height * s.danmakuArea) / lineHeight) -
      (s.danmakuArea === 1 ? 1 : 0),
  );
  const options = {
    width,
    rows,
    duration: s.danmakuDuration,
    rate: 1,
    useSystemFont: fontSystem,
    followSpeed: s.danmakuFollowSpeed,
    massive: s.danmakuMassive,
  };
  const latest = useRef({
    indexed,
    sorted,
    time,
    paused,
    buffering,
    isCurrent,
    getGeneration,
    seekGeneration,
    options,
    s,
    useSystemFont: fontSystem,
    enabled,
    ownedCanvas,
    timerRunning,
  });
  latest.current = {
    indexed,
    sorted,
    time,
    paused,
    buffering,
    isCurrent,
    getGeneration,
    seekGeneration,
    options,
    s,
    useSystemFont: fontSystem,
    enabled,
    ownedCanvas,
    timerRunning,
  };
  const scheduler = useRef<SourceDanmakuScheduler | null>(null);
  useLayoutEffect(() => {
    if (externalPeriodic) return;
    if (timerRunning) scheduler.current?.restartPeriodic();
    else scheduler.current?.pausePeriodic();
  }, [timerRunning, timerEpoch, externalPeriodic]);
  const syncMovement = useRef<(() => void) | null>(null);
  const previousOption = useRef(option);
  useLayoutEffect(() => {
    syncMovement.current?.();
  }, [paused, option, width, rows]);
  useLayoutEffect(() => {
    const old = previousOption.current;
    if (old.lineHeight === option.lineHeight) {
      if (option.hideTop && !old.hideTop) engine.clearType(5);
      if (option.hideBottom && !old.hideBottom) engine.clearType(4);
      if (option.hideScroll && !old.hideScroll) engine.clearType(1);
      if (
        old.fontSize !== option.fontSize ||
        old.fontWeight !== option.fontWeight ||
        old.strokeWidth !== option.strokeWidth
      ) {
        engine.rebuildGlyphs(
          width,
          text =>
            fallbackGlyphWidth(text, option.fontSize) + option.strokeWidth,
        );
      }
    }
    previousOption.current = option;
    setActive(previous =>
      engine.items.length || previous.length
        ? engine.items.map(item => ({ ...item }))
        : previous,
    );
  }, [engine, option, width]);
  useEffect(() => {
    scheduler.current?.invalidate();
    engine.clear();
    setActive([]);
  }, [engine, seekGeneration, snapshot.generation]);
  useEffect(() => {
    engine.clearVisible();
    setActive([]);
  }, [engine, width, height, canvasClearGeneration, fullscreenClearGeneration]);
  useEffect(() => {
    const clock = new DanmakuMotionClock(
      engine,
      danmakuMotionNow(),
      !latest.current.paused,
      latest.current.options,
    );
    const publish = () =>
      setActive(old =>
        engine.items.length || old.length
          ? engine.items.map(item => ({ ...item }))
          : old,
      );
    const advance = () => {
      const value = latest.current;
      clock.sync(danmakuMotionNow(), !value.paused, value.options);
    };
    const shieldOnly = (entry: DanmakuEntry) =>
      filterDanmaku([entry], {
        ...latest.current.s,
        danmakuTop: true,
        danmakuBottom: true,
        danmakuScroll: true,
        danmakuBiliBiliSource: true,
        danmakuGamerSource: true,
        danmakuDanDanSource: true,
        danmakuDeduplication: false,
      }).length === 0;
    // A canvas command bypasses the periodic dataset/source/shield filters.
    // Type visibility still belongs to the pinned canvas itself.
    const detachAdmission = ownedCanvas.attachAdmission(content => {
      const value = latest.current;
      if (!value.ownedCanvas.isCurrent() || !(value.isCurrent?.() ?? true))
        return;
      const type = content.type ?? 1,
        option = value.ownedCanvas.getSnapshot().option;
      if (
        (type === 1 && option.hideScroll) ||
        (type === 4 && option.hideBottom) ||
        (type === 5 && option.hideTop)
      )
        return;
      advance();
      engine.add(
        {
          ...content,
          text: content.text,
          color: content.color ?? '#ffffff',
          type,
          time: 0,
          source: 'canvas',
        },
        value.options,
        text => {
          const measured = value.useSystemFont
            ? undefined
            : measureFlutterTextWidth(
                text,
                value.s.danmakuFontSize,
                Math.min(900, (value.s.danmakuFontWeight + 1) * 100),
              );
          return (
            (measured ?? fallbackGlyphWidth(text, value.s.danmakuFontSize)) +
            (value.s.danmakuBorder ? value.s.danmakuBorderSize : 0)
          );
        },
      );
      // The original paused screen mutates its collection without a tick or
      // notifier; the next resume/options/clear repaint exposes that mutation.
      if (!value.paused) publish();
    });
    const emit = (entry: DanmakuEntry) => {
      advance();
      const value = latest.current;
      // The canvas owns type visibility; source selection happened at scheduling.
      if (
        filterDanmaku([entry], {
          ...value.s,
          danmakuDeduplication: false,
          danmakuBiliBiliSource: true,
          danmakuGamerSource: true,
          danmakuDanDanSource: true,
        }).length === 0
      ) {
        publish();
        return;
      }
      engine.add(entry, value.options, text => {
        const size = value.s.danmakuFontSize,
          weight = Math.min(900, (value.s.danmakuFontWeight + 1) * 100);
        const measured = value.useSystemFont
          ? undefined
          : measureFlutterTextWidth(text, size, weight);
        return (
          (measured ??
            Array.from(text).reduce(
              (total, char) =>
                total + (/[\u0000-\u007f]/.test(char) ? 0.58 : 1),
              0,
            ) * size) +
          (value.s.danmakuBorder ? value.s.danmakuBorderSize : 0)
        );
      });
      publish();
    };
    const owner = externalPeriodic ? null : new SourceDanmakuScheduler(
      () => {
        const value = latest.current,
          playback = value.ownedCanvas.readPlayback();
        return {
          positionMicroseconds: danmakuPlaybackMicroseconds(
            playback ? playback.positionMs / 1000 : value.time,
          ),
          offsetSeconds: value.s.danmakuTimeOffset,
          playing: playback?.playing ?? !value.paused,
          buffering: playback?.buffering ?? value.buffering,
          enabled: value.enabled,
          current:
            value.ownedCanvas.isCurrent() && (value.isCurrent?.() ?? true),
          generation:
            (value.getGeneration?.() ?? value.seekGeneration) +
            value.ownedCanvas.getSnapshot().generation,
          entriesAt: (second: number) =>
            value.indexed.get(String(second)) ?? [],
          sourceEnabled: (entry: DanmakuEntry) =>
            isDanmakuSourceEnabled(entry, value.s),
          colorEnabled: value.s.danmakuColor,
          blocked: shieldOnly,
        };
      },
      emit,
    );
    scheduler.current = owner;
    if (!latest.current.timerRunning) owner?.pausePeriodic();
    const timeline = new SourceDanmakuPosition(
      (ownedCanvas.readPlayback()?.positionMs ?? latest.current.time * 1000) / 1000,
    );
    const detachPosition = externalPeriodic ? ownedCanvas.attachPosition((position, rate, playing, reset) => {
      if (reset) {
        timeline.reset(position);
        return;
      }
      const range = timeline.advance(position, rate);
      if (!range) return;
      if (range.jumped) {
        engine.clear();
        publish();
        return;
      }
      const value = latest.current;
      if (!playing || !value.enabled || !(value.isCurrent?.() ?? true)) return;
      for (const entry of sourceDanmakuBetween(value.sorted, range.from, range.to, value.s.danmakuTimeOffset)) {
        if (isDanmakuSourceEnabled(entry, value.s) && !shieldOnly(entry))
          emit(value.s.danmakuColor ? entry : { ...entry, color: '#ffffff' });
      }
    }) : undefined;
    const sync = () => {
      advance();
      publish();
    };
    syncMovement.current = sync;
    // This clock only moves/retires visible canvas items; it cannot emit data.
    const movement = setInterval(() => {
      advance();
      if (!latest.current.paused) publish();
    }, 100);
    return () => {
      owner?.dispose();
      detachAdmission();
      detachPosition?.();
      if (syncMovement.current === sync) syncMovement.current = null;
      clearInterval(movement);
      if (scheduler.current === owner) scheduler.current = null;
    };
  }, [engine, ownedCanvas, runtime, externalPeriodic]);
  return (
    <View
      pointerEvents="none"
      importantForAccessibility="no-hide-descendants"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width,
        height,
        overflow: 'hidden',
        opacity: option.opacity,
      }}
    >
      {active.map(item => (
        <Bullet
          key={item.key}
          entry={item}
          width={width}
          height={height}
          lineHeight={lineHeight}
          paused={paused}
          rate={rate}
          useSystemFont={item.useSystemFont ?? fontSystem}
          appearance={s}
        />
      ))}
    </View>
  );
}
function fallbackGlyphWidth(text: string, size: number) {
  return (
    Array.from(text).reduce(
      (total, char) => total + (/[\u0000-\u007f]/.test(char) ? 0.58 : 1),
      0,
    ) * size
  );
}
function Bullet({
  entry,
  width,
  height,
  lineHeight,
  paused,
  rate,
  useSystemFont,
  appearance: s,
}: {
  entry: LiveDanmaku;
  appearance: AppSettings;
  width: number;
  height: number;
  lineHeight: number;
  paused: boolean;
  rate: number;
  useSystemFont: boolean;
}) {
  const x = useRef(new Animated.Value(width)).current;
  const fixed = entry.type !== 1;
  useEffect(() => {
    x.stopAnimation();
    x.setValue(width - entry.progress * (width + entry.textWidth));
    if (fixed || paused) return;
    const animation = Animated.timing(x, {
      toValue: -entry.textWidth,
      duration: Math.max(
        1,
        ((1 - entry.progress) * s.danmakuDuration * 1000) /
          (s.danmakuFollowSpeed ? Math.max(0.01, rate) : 1),
      ),
      easing: Easing.linear,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [
    x,
    entry.progress,
    entry.textWidth,
    width,
    fixed,
    paused,
    rate,
    s.danmakuDuration,
    s.danmakuFollowSpeed,
  ]);
  const glyphHeight =
    s.danmakuFontSize * 1.3 + (s.danmakuBorder ? s.danmakuBorderSize : 0);
  const top =
    entry.type === 4
      ? height - entry.row * lineHeight - glyphHeight
      : entry.row * lineHeight;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: fixed ? (width - entry.textWidth) / 2 : 0,
        top,
        transform: fixed ? [] : [{ translateX: x }],
      }}
    >
      <DanmakuGlyph
        text={entry.text}
        color={entry.color}
        width={entry.textWidth}
        useSystemFont={useSystemFont}
        appearance={s}
        selfSend={Boolean(entry.selfSend)}
        isColorful={Boolean(entry.isColorful)}
      />
    </Animated.View>
  );
}
/** SkParagraph foreground stroke mirrors canvas_danmaku's two-paragraph painting. */
function DanmakuGlyph({
  text,
  color,
  width,
  useSystemFont,
  appearance: s,
  selfSend = false,
  isColorful = false,
}: {
  selfSend?: boolean;
  isColorful?: boolean;
  text: string;
  color: string;
  width: number;
  useSystemFont: boolean;
  appearance: AppSettings;
}) {
  const stroke = s.danmakuBorder ? s.danmakuBorderSize : 0;
  const weight = Math.min(900, (s.danmakuFontWeight + 1) * 100);
  const font = useSystemFont ? undefined : getFlutterFont();
  const layout = useMemo(() => {
    if (!font) return null;
    const { Skia, PaintStyle, TileMode } =
      require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
    const textStyle = {
      fontFamilies: [FLUTTER_FONT_FAMILY],
      fontSize: s.danmakuFontSize,
      fontStyle: { weight },
    };
    const make = (outline: boolean, rectHeight = 0) => {
      const builder = Skia.ParagraphBuilder.Make({ maxLines: 1 }, font);
      const paint = Skia.Paint();
      paint.setColor(Skia.Color(outline ? '#000000' : color));
      if (outline) {
        paint.setStyle(PaintStyle.Stroke);
        paint.setStrokeWidth(stroke);
        if (isColorful) {
          const h = rectHeight;
          paint.setShader(
            Skia.Shader.MakeLinearGradient(
              { x: 0, y: h / 2 },
              { x: width - (selfSend ? 4 : 0), y: h / 2 },
              [Skia.Color('#f2509e'), Skia.Color('#308bcd')],
              null,
              TileMode.Clamp,
            ),
          );
        }
      }
      builder.pushStyle(textStyle, paint).addText(text);
      const paragraph = builder.build();
      paragraph.layout(100000);
      builder.dispose?.();
      paint.dispose?.();
      return paragraph;
    };
    const fill = make(false),
      outline = stroke ? make(true, fill.getHeight() + stroke) : undefined;
    return { fill, outline, height: Math.ceil(fill.getHeight() + stroke) };
  }, [
    font,
    s.danmakuFontSize,
    weight,
    color,
    stroke,
    text,
    isColorful,
    width,
    selfSend,
  ]);
  useEffect(
    () => () => {
      layout?.fill.dispose?.();
      layout?.outline?.dispose?.();
    },
    [layout],
  );
  if (layout) {
    const g = sourceCanvasGlyphGeometry(
      width - stroke - (selfSend ? 4 : 0),
      layout.fill.getHeight(),
      stroke,
      selfSend,
      PixelRatio.get(),
    );
    const { Canvas, Paragraph, Rect } =
      require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
    return (
      <Canvas style={{ width: g.rasterWidth, height: g.rasterHeight }}>
        {layout.outline ? (
          <Paragraph
            paragraph={layout.outline}
            x={g.textX}
            y={g.textY}
            width={Math.ceil(width)}
          />
        ) : null}
        <Paragraph
          paragraph={layout.fill}
          x={g.textX}
          y={g.textY}
          width={Math.ceil(width)}
        />
        {selfSend ? (
          <Rect
            x={0}
            y={0}
            width={width}
            height={g.height}
            color="#4caf50"
            style="stroke"
            strokeWidth={stroke}
          />
        ) : null}
      </Canvas>
    );
  }
  // TODO(htyf-native): system-font fallback still needs exact paragraph/stroke-gradient raster acceptance; see docs/htyf-migration-gaps.md.
  const style = {
    fontSize: s.danmakuFontSize,
    fontWeight: String(weight) as '500',
    color,
    fontFamily: useSystemFont ? undefined : 'MI_Sans_Regular',
    includeFontPadding: false,
  };
  return (
    <View
      style={{
        width: Math.ceil(width),
        minHeight: s.danmakuFontSize * 1.3 + stroke,
        paddingVertical: stroke / 2,
        paddingHorizontal: stroke / 2 + (selfSend ? 2 : 0),
        overflow: 'hidden',
      }}
    >
      {stroke
        ? Array.from({ length: 16 }, (_, i) => (
            <Text
              key={i}
              numberOfLines={1}
              allowFontScaling={false}
              style={[
                style,
                {
                  position: 'absolute',
                  left:
                    stroke / 2 +
                    (selfSend ? 2 : 0) +
                    (Math.cos((i * Math.PI) / 8) * stroke) / 2,
                  top: stroke / 2 + (Math.sin((i * Math.PI) / 8) * stroke) / 2,
                  color: '#000000',
                },
              ]}
            >
              {text}
            </Text>
          ))
        : null}
      <Text numberOfLines={1} allowFontScaling={false} style={style}>
        {text}
      </Text>
      {selfSend ? (
        <SelfSendFrame
          width={width}
          height={s.danmakuFontSize * 1.3 + stroke}
          stroke={stroke}
        />
      ) : null}
    </View>
  );
}
/** Skia preserves the original zero-width hairline and centered/clipped stroke;
 * fallback system-font paragraph height remains an existing native metric gate. */
function SelfSendFrame({
  width,
  height,
  stroke,
}: {
  width: number;
  height: number;
  stroke: number;
}) {
  const g = sourceCanvasGlyphGeometry(
    width - stroke - 4,
    height - stroke,
    stroke,
    true,
    PixelRatio.get(),
  );
  const { Canvas, Rect } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  return (
    <Canvas
      testID="source-self-send-frame"
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: g.rasterWidth,
        height: g.rasterHeight,
      }}
    >
      <Rect
        x={0}
        y={0}
        width={width}
        height={height}
        color="#4caf50"
        style="stroke"
        strokeWidth={stroke}
      />
    </Canvas>
  );
}
