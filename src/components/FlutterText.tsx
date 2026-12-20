import { forwardRef, useMemo, useState } from 'react';
import {
  StyleSheet,
  Text as NativeText,
  View,
  useWindowDimensions,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/AppText';
import { getFlutterFont, FLUTTER_FONT_FAMILY } from '@/services/flutter-font';
import { useSettingsStore } from '@/stores/settings-store';
import type { SkParagraph, SkParagraphStyle } from '@shopify/react-native-skia';
import { materialText, type MaterialTextRole } from '@/theme/material-text';
import { skeletonTextRect } from '@/utils/skeleton-text';
import type { SharedValue } from 'react-native-reanimated';
import type { SourceRgba } from '@/utils/source-implicit-decoration';

const textKeys = new Set([
  'color',
  'fontFamily',
  'fontSize',
  'fontStyle',
  'fontWeight',
  'fontVariant',
  'includeFontPadding',
  'letterSpacing',
  'lineHeight',
  'textAlign',
  'textAlignVertical',
  'textDecorationLine',
  'textDecorationColor',
  'textDecorationStyle',
  'textShadowColor',
  'textShadowOffset',
  'textShadowRadius',
  'textTransform',
  'writingDirection',
]);
/**
 * Source headings/labels use SkParagraph, as Flutter does. Native Text remains
 * the layout and accessibility node; the pointer-transparent canvas supplies
 * glyphs only. Rich/selectable text retains native rendering.
 */
export const FlutterText = forwardRef<
  NativeText,
  TextProps & {
    variant?: MaterialTextRole;
    intrinsic?: boolean;
    measuredAdvance?: number;
    /** Paint together with the host surface for short-lived, text-only controls. */
    nativePaint?: boolean;
    showWhileMeasuring?: boolean;
    bone?: boolean;
    /** Flat glyph color only; retains original layout and excludes skeletons. */
    animatedColor?: SharedValue<SourceRgba>;
    /** Family selected by the owning Source TextStyle controller. */
    sourceSystemFont?: boolean;
  }
>(function FlutterText(
  {
    variant,
    intrinsic,
    measuredAdvance,
    nativePaint,
    showWhileMeasuring,
    bone,
    animatedColor,
    sourceSystemFont,
    ...input
  },
  ref,
) {
  const props = {
    ...input,
    style: [variant ? materialText[variant] : undefined, input.style],
  };
  const setting = useSettingsStore(
    s => sourceSystemFont ?? s.settings.useSystemFont,
  );
  const system = sourceSystemFont ?? setting;
  const { fontScale } = useWindowDimensions();
  const font = getFlutterFont();
  const simple =
    typeof props.children === 'string' || typeof props.children === 'number';
  if (
    nativePaint ||
    system ||
    !font ||
    !simple ||
    props.selectable ||
    props.onPress ||
    props.onLongPress
  ) {
    if (bone)
      return <NativeBoneText {...props} sourceSystemFont={system} ref={ref} />;
    if (animatedColor) {
      const { SourceAnimatedNativeText } =
        require('./SourceAnimatedTextPaint') as typeof import('./SourceAnimatedTextPaint');
      return (
        <SourceAnimatedNativeText
          {...props}
          animatedColor={animatedColor}
          sourceSystemFont={system}
          ref={ref}
        />
      );
    }
    return <AppText {...props} sourceSystemFont={system} ref={ref} />;
  }
  return (
    <ParagraphText
      {...props}
      ref={ref}
      text={String(props.children)}
      fontScale={fontScale}
      intrinsic={intrinsic}
      measuredAdvance={measuredAdvance}
      showWhileMeasuring={showWhileMeasuring}
      bone={bone}
      animatedColor={animatedColor}
    />
  );
});

const ParagraphText = forwardRef<
  NativeText,
  TextProps & {
    text: string;
    fontScale: number;
    intrinsic?: boolean;
    measuredAdvance?: number;
    showWhileMeasuring?: boolean;
    bone?: boolean;
    animatedColor?: SharedValue<SourceRgba>;
  }
>(function ParagraphText(
  {
    text,
    fontScale,
    intrinsic,
    measuredAdvance,
    showWhileMeasuring,
    bone,
    animatedColor,
    ...props
  },
  ref,
) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const style = StyleSheet.flatten(props.style) ?? {};
  const visual: TextStyle = {},
    box: ViewStyle = {};
  for (const [key, value] of Object.entries(style)) {
    if (textKeys.has(key)) (visual as Record<string, unknown>)[key] = value;
    else (box as Record<string, unknown>)[key] = value;
  }
  const scale =
    props.allowFontScaling === false
      ? 1
      : Math.min(
          fontScale,
          props.maxFontSizeMultiplier && props.maxFontSizeMultiplier >= 1
            ? props.maxFontSizeMultiplier
            : Infinity,
        );
  const fontSize = (visual.fontSize ?? 14) * scale;
  const lineHeight = visual.lineHeight ? visual.lineHeight * scale : undefined;
  const weight =
    visual.fontWeight === 'bold' ? 700 : Number(visual.fontWeight) || 400;
  const color = String(visual.color ?? '#000000');
  const align = visual.textAlign;
  const letterSpacing = (visual.letterSpacing ?? 0) * scale;
  const maxLines = props.numberOfLines;
  const tabular = visual.fontVariant?.includes('tabular-nums') ?? false;
  const fitted = props.adjustsFontSizeToFit && maxLines === 1;
  // FlutterLabel already shaped this run. Use its advance on the first
  // commit, without waiting for a native layout event after rotation.
  const knownWidth =
    measuredAdvance !== undefined &&
    Number.isFinite(measuredAdvance) &&
    measuredAdvance > 0;
  // Rounding up a constrained run can hide its final ellipsis.
  const layoutWidth = knownWidth
    ? intrinsic ? Math.ceil(measuredAdvance) : measuredAdvance
    : size.width;
  const layout = useMemo<{
    paragraph: SkParagraph;
    paintStyle: SkParagraphStyle;
    ratio: number;
    intrinsicWidth: number;
    width: number;
    height: number;
  } | null>(() => {
    if (layoutWidth <= 0) return null;
    const { Skia, TextAlign } =
      require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
    const paragraphStyle = (ratio: number): SkParagraphStyle => ({
      textAlign:
        align === 'center'
          ? TextAlign.Center
          : align === 'right'
            ? TextAlign.Right
            : align === 'justify'
              ? TextAlign.Justify
              : TextAlign.Left,
      maxLines: maxLines || undefined,
      ellipsis: maxLines ? '…' : undefined,
      textStyle: {
        fontFamilies: [FLUTTER_FONT_FAMILY],
        fontSize: fontSize * ratio,
        fontStyle: { weight },
        color: Skia.Color(color),
        letterSpacing: letterSpacing * ratio,
        halfLeading: true,
        fontFeatures: tabular ? [{ name: 'tnum', value: 1 }] : undefined,
        heightMultiplier: lineHeight ? lineHeight / fontSize : undefined,
      },
    });
    const build = (ratio: number) => {
      const builder = Skia.ParagraphBuilder.Make(
        paragraphStyle(ratio),
        getFlutterFont(),
      );
      const result = builder.addText(text).build();
      // The host's native ParagraphBuilder is GC managed and may omit dispose.
      builder.dispose?.();
      result.layout(layoutWidth);
      return result;
    };
    let result = build(1),
      ratio = 1;
    const fullWidth = result.getMaxIntrinsicWidth();
    if (fitted && fullWidth > layoutWidth) {
      ratio = layoutWidth / fullWidth;
      result = build(ratio);
    }
    // Intrinsic labels use the actual shaped advance, while constrained
    // paragraphs keep the parent width and retain source wrapping.
    let width = layoutWidth;
    let intrinsicWidth = result.getMaxIntrinsicWidth();
    if (intrinsic) {
      // Some host SkParagraph builds omit terminal letter spacing from
      // maxIntrinsicWidth. Measure a fully shaped, unwrapped line as well.
      result.layout(100000);
      intrinsicWidth = Math.max(intrinsicWidth, result.getLongestLine());
      // This host rounds paragraph widths to whole logical points. Reserve a
      // complete point for intrinsic labels so the final paint cannot wrap.
      const shapedWidth = Math.ceil(intrinsicWidth);
      width = Math.max(layoutWidth, shapedWidth);
      result.layout(width);
    }
    // getMaxWidth() truncates the supplied width in this host build. Passing
    // that value back to <Paragraph> reflows an otherwise fitting fractional
    // line (56.4pt into 56pt). Retain the exact layout input for the draw thread.
    return {
      paragraph: result,
      paintStyle: paragraphStyle(ratio),
      ratio,
      intrinsicWidth,
      width,
      height: result.getHeight(),
    };
  }, [
    text,
    layoutWidth,
    fontSize,
    lineHeight,
    weight,
    color,
    align,
    letterSpacing,
    maxLines,
    tabular,
    fitted,
    intrinsic,
  ]);
  const paragraph = layout?.paragraph;
  const canPaint =
    !!paragraph && (size.height > 0 || (knownWidth && layout!.height > 0));
  const preview = showWhileMeasuring && !canPaint && !bone && !animatedColor;
  // Canvas commits on the render thread. Let its retained JSI references and GC
  // release paragraphs, as in Skia's Paragraph examples; do not invalidate a
  // paragraph while an earlier canvas commit can still draw it.
  const { Canvas, Paragraph, RoundedRect } =
    require('@shopify/react-native-skia') as typeof import('@shopify/react-native-skia');
  // Ordinary/skeleton labels retain their previous dependency and draw paths.
  const AnimatedParagraph =
    animatedColor && !bone
      ? (
          require('./SourceAnimatedTextPaint') as typeof import('./SourceAnimatedTextPaint')
        ).SourceAnimatedParagraph
      : undefined;
  return (
    <View
      style={[
        box,
        intrinsic && layout
          ? { minWidth: Math.ceil(layout.intrinsicWidth) }
          : undefined,
      ]}
    >
      <NativeText
        {...props}
        ref={ref}
        adjustsFontSizeToFit={false}
        onLayout={event => {
          const { width, height } = event.nativeEvent.layout;
          setSize(old =>
            old.width === width && old.height === height
              ? old
              : { width, height },
          );
          props.onLayout?.(event);
        }}
        style={[
          visual,
          layout ? { height: layout.height } : undefined,
          intrinsic && layout
            ? {
                minWidth: Math.ceil(layout.intrinsicWidth),
              }
            : undefined,
          fitted && layout
            ? {
                fontSize: (visual.fontSize ?? 14) * layout.ratio,
                lineHeight: visual.lineHeight
                  ? visual.lineHeight * layout.ratio
                  : undefined,
              }
            : undefined,
          {
            fontFamily: 'MI_Sans_Regular',
            color: preview ? color : 'transparent',
            textShadowColor: 'transparent',
          },
        ]}
      />
      {canPaint && paragraph ? (
        <Canvas
          pointerEvents="none"
          accessible={false}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={[
            StyleSheet.absoluteFill,
            {
              width: layout!.width,
              height: Math.max(size.height, layout!.height),
            },
          ]}
        >
          {bone ? (
            paragraph.getLineMetrics().map((line, index, lines) => {
              const rect = skeletonTextRect(line, lines.length, layout!.width);
              return (
                <RoundedRect
                  key={index}
                  {...rect}
                  r={rect.height / 2}
                  color="#000"
                />
              );
            })
          ) : animatedColor && AnimatedParagraph ? (
            <AnimatedParagraph
              color={animatedColor}
              font={getFlutterFont()!}
              text={text}
              style={layout!.paintStyle}
              width={layout!.width}
            />
          ) : (
            <Paragraph
              paragraph={paragraph}
              x={0}
              y={0}
              width={layout!.width}
            />
          )}
        </Canvas>
      ) : null}
    </View>
  );
});

const NativeBoneText = forwardRef<
  NativeText,
  TextProps & { sourceSystemFont?: boolean }
>(function NativeBoneText(props, ref) {
  const [lines, setLines] = useState<
    {
      x: number;
      y: number;
      width: number;
      height: number;
      ascender: number;
      descender: number;
    }[]
  >([]);
  const flat = StyleSheet.flatten(props.style) ?? {};
  const box = Object.fromEntries(
    Object.entries(flat).filter(([key]) => !textKeys.has(key)),
  );
  return (
    <View style={box}>
      <AppText
        {...props}
        ref={ref}
        style={[
          Object.fromEntries(
            Object.entries(flat).filter(([key]) => textKeys.has(key)),
          ),
          { color: 'transparent' },
        ]}
        onTextLayout={event => {
          setLines(event.nativeEvent.lines);
          props.onTextLayout?.(event);
        }}
      />
      {lines.map((line, index) => {
        const height = line.ascender - Math.abs(line.descender);
        return (
          <View
            key={index}
            style={{
              position: 'absolute',
              left: line.x,
              top: line.y + Math.abs(line.descender),
              width: line.width,
              height: height * 1.2,
              borderRadius: height * 0.6,
              backgroundColor: '#000',
            }}
          />
        );
      })}
    </View>
  );
});
