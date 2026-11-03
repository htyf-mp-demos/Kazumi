import { useEffect, type ReactNode } from 'react';
import { useColorScheme, View } from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedProps,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSettingsStore } from '@/stores/settings-store';
const AnimatedGradient = Animated.createAnimatedComponent(LinearGradient);
/** Pinned Skeletonizer 2.1.3: 2000ms, -.5..1.5, diagonal .35..65 and .1/.3/.4 stops. */
export function SourceSkeleton({
  height,
  width = '100%',
  children,
}: {
  height: number;
  width?: number | '100%';
  children: ReactNode;
}) {
  const system = useColorScheme(),
    mode = useSettingsStore(state => state.settings.themeMode),
    dark = mode === 'dark' || (mode === 'system' && system === 'dark');
  const reduced = useReducedMotion(),
    phase = useSharedValue(-0.5);
  useEffect(() => {
    if (reduced) phase.value = -0.5;
    else
      phase.value = withRepeat(
        withTiming(1.5, { duration: 2000, easing: Easing.linear }),
        -1,
        false,
      );
    return () => cancelAnimation(phase);
  }, [reduced, phase]);
  const animatedProps = useAnimatedProps(() => ({
    x1: `${phase.value * 100}%`,
    x2: `${(phase.value + 1) * 100}%`,
  }));
  const base = dark ? '#3a3a3a' : '#ebebf4',
    highlight = dark ? '#424242' : '#f4f4f4';
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="加载中"
      style={{ width, height }}
      pointerEvents="none"
    >
      <MaskedView
        style={{ width: '100%', height }}
        maskElement={
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ height, width: '100%' }}
          >
            {children}
          </View>
        }
      >
        <Svg width="100%" height={height}>
          <Defs>
            <AnimatedGradient
              id="sourceShimmer"
              animatedProps={animatedProps}
              y1="35%"
              y2="65%"
            >
              <Stop offset=".1" stopColor={base} />
              <Stop offset=".3" stopColor={highlight} />
              <Stop offset=".4" stopColor={base} />
            </AnimatedGradient>
          </Defs>
          <Rect width="100%" height={height} fill="url(#sourceShimmer)" />
        </Svg>
      </MaskedView>
    </View>
  );
}
export function SkeletonBone({
  width = '100%',
  height,
  radius = height / 2,
}: {
  width?: number | '100%' | `${number}%`;
  height: number;
  radius?: number;
}) {
  return (
    <View
      style={{ width, height, borderRadius: radius, backgroundColor: '#000' }}
    />
  );
}
/** Source infoBodyBone uses unscaled Bone.text/Bone.multiText default 14pt. */
export function InfoOverviewSkeleton({ width }: { width: number }) {
  const rows = Math.ceil(4 / Math.max(1, Math.floor((width + 8) / 96))),
    height = 18 + 8 + 140 + 16 + 18 + 8 + rows * 32 + (rows - 1) * 8;
  return (
    <SourceSkeleton height={height}>
      <SkeletonBone width={50} height={18} />
      <View style={{ height: 8 }} />
      {Array.from({ length: 7 }, (_, index) => (
        <View key={index} style={{ paddingVertical: 3 }}>
          <SkeletonBone width={index === 6 ? '65%' : '100%'} height={14} />
        </View>
      ))}
      <View style={{ height: 16 }} />
      <SkeletonBone width={50} height={18} />
      <View style={{ height: 8 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {Array.from({ length: 4 }, (_, index) => (
          <SkeletonBone key={index} width={88} height={32} radius={8} />
        ))}
      </View>
    </SourceSkeleton>
  );
}
