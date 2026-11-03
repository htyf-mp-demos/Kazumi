import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Animated,
  BackHandler,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import jssdk from '@htyf-mp/js-sdk';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { ScreenHeader } from '@/components/ScreenHeader';
import { StateIconBadge } from '@/components/StateIconBadge';
import { NetworkMirrorSettings } from '@/components/NetworkMirrorSettings';
import { PluginCatalog } from '@/components/PluginCatalog';
import { MaterialButton, TreeDialog } from '@/components/MaterialUi';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { disclaimer } from '@/content/disclaimer';
import { useSettingsStore } from '@/stores/settings-store';
import { usePluginStore } from '@/stores/plugin-store';
import { colors, useThemeColors } from '@/theme/colors';
import { easeInOutCubicEmphasized } from '@/theme/source-motion';
import type { RootStackParamList } from '@/navigation/types';

type Step = 'welcome' | 'updates' | 'mirrors' | 'rules';
const labels: Record<Step, string> = {
  welcome: '使用约定',
  updates: '更新来源',
  mirrors: '访问加速',
  rules: '添加规则',
};
const steps: Step[] =
  Platform.OS === 'android'
    ? ['welcome', 'updates', 'mirrors', 'rules']
    : ['welcome', 'mirrors', 'rules'];
/** Flutter onboarding: platform-specific steps, swipe paging and guarded finish. */
export function OnboardingScreen() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const dimensions = useWindowDimensions(),
    insets = useSafeAreaInsets(),
    reduced = useReducedMotion();
  const [step, setStep] = useState(0),
    [agreed, setAgreed] = useState(false),
    [skipDialog, setSkipDialog] = useState(false);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const pager = useRef<ScrollView>(null),
    position = useRef(new Animated.Value(0)).current;
  const busy = useRef(false),
    finishing = useRef(false),
    current = useRef(0);
  const horizontalPadding = dimensions.width < 600 ? 20 : 32;
  const width =
    area.width || Math.min(dimensions.width, 1184) - horizontalPadding * 2;
  const move = useCallback(
    (index: number) => {
      if (busy.current || index < 0 || index >= steps.length) return;
      Keyboard.dismiss();
      busy.current = true;
      if (reduced) {
        pager.current?.scrollTo({ x: index * width, animated: false });
        current.current = index;
        setStep(index);
        busy.current = false;
        return;
      }
      position.setValue(current.current * width);
      Animated.timing(position, {
        toValue: index * width,
        duration: 400,
        easing: easeInOutCubicEmphasized,
        useNativeDriver: false,
      }).start(() => {
        current.current = index;
        setStep(index);
        busy.current = false;
      });
    },
    [position, reduced, width],
  );
  useEffect(() => {
    const id = position.addListener(({ value }) =>
      pager.current?.scrollTo({ x: value, animated: false }),
    );
    return () => {
      position.removeListener(id);
      position.stopAnimation();
    };
  }, [position]);
  useEffect(() => {
    pager.current?.scrollTo({ x: current.current * width, animated: false });
  }, [width]);
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        if (current.current > 0) move(current.current - 1);
        return true;
      });
      const remove = nav.addListener('beforeRemove', event => {
        if (finishing.current) return;
        event.preventDefault();
        if (current.current > 0) move(current.current - 1);
      });
      return () => {
        sub.remove();
        remove();
      };
    }, [nav, move]),
  );
  const finish = () => {
    finishing.current = true;
    useSettingsStore.getState().set('onboardingCompleted', true);
    nav.reset({
      index: 0,
      routes: [
        {
          name: 'MainTabs',
          params: {
            screen: useSettingsStore.getState().settings.defaultStartupPage,
          },
        },
      ],
    });
  };
  const next = () => {
    if (busy.current) return;
    if (!agreed) setAgreed(true);
    if (step === steps.length - 1) {
      if (!usePluginStore.getState().installedRules.length) setSkipDialog(true);
      else finish();
    } else move(step + 1);
  };
  const stacked = width < 320 || dimensions.fontScale > 1.5;
  const primaryLabel = !agreed
    ? '同意并继续'
    : step === steps.length - 1
      ? '开始使用'
      : '继续';
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader title="" />
      <View
        style={{
          flex: 1,
          paddingBottom: insets.bottom,
          width: '100%',
          maxWidth: 1184,
          alignSelf: 'center',
          paddingHorizontal: horizontalPadding,
        }}
      >
        <View
          accessibilityLabel={`第 ${step + 1} 步，共 ${steps.length} 步，${labels[steps[step]]}`}
          accessibilityLiveRegion="polite"
          style={{ paddingTop: 8, paddingBottom: 12 }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Text
              variant="labelLarge"
              style={{ flex: 1, color: colors.primary, fontWeight: '700' }}
            >
              {labels[steps[step]]}
            </Text>
            <Text
              variant="labelLarge"
              intrinsic
              style={{ color: colors.textSecondary }}
            >{`${step + 1} / ${steps.length}`}</Text>
          </View>
          <View style={{ height: 12 }} />
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {steps.map((value, index) => (
              <ProgressPill key={value} active={index <= step} />
            ))}
          </View>
        </View>
        <View
          style={{ flex: 1 }}
          onLayout={event => {
            const { width: w, height } = event.nativeEvent.layout;
            setArea(old =>
              old.width === w && old.height === height
                ? old
                : { width: w, height },
            );
          }}
        >
          <ScrollView
            ref={pager}
            horizontal
            pagingEnabled
            bounces={false}
            scrollEnabled={agreed}
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={event => {
              const index = Math.max(
                0,
                Math.min(
                  steps.length - 1,
                  Math.round(event.nativeEvent.contentOffset.x / width),
                ),
              );
              if (index !== current.current) {
                current.current = index;
                setStep(index);
              }
            }}
            contentContainerStyle={{ height: '100%' }}
          >
            {steps.map((value, index) => (
              <View
                key={value}
                style={{ width, height: '100%' }}
                accessibilityElementsHidden={index !== step}
                importantForAccessibility={
                  index !== step ? 'no-hide-descendants' : 'auto'
                }
              >
                <StepPage
                  step={value}
                  width={width}
                  height={area.height}
                  loadRules={step >= index - 1}
                />
              </View>
            ))}
          </ScrollView>
        </View>
        <View
          style={{
            paddingVertical: 12,
            flexDirection: stacked ? 'column-reverse' : 'row',
            alignItems: stacked ? 'stretch' : 'center',
            gap: stacked ? 4 : 16,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={step ? '上一步' : '退出'}
            onPress={() => (step ? move(step - 1) : void jssdk.closeApp())}
            style={({ pressed }) => ({
              minHeight: 56,
              minWidth: 88,
              borderRadius: 28,
              paddingHorizontal: 12,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed
                ? colors.textSecondary + '14'
                : 'transparent',
            })}
          >
            <Text
              variant="labelLarge"
              intrinsic
              style={{ color: colors.textSecondary }}
            >
              {step ? '上一步' : '退出'}
            </Text>
          </Pressable>
          {!stacked ? <View style={{ flex: 1 }} /> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={primaryLabel}
            onPress={next}
            style={({ pressed }) => ({
              minHeight: 56,
              minWidth: 176,
              borderRadius: 28,
              paddingHorizontal: 24,
              paddingVertical: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: pressed ? colors.primaryPressed : colors.primary,
            })}
          >
            <Text
              variant="titleMedium"
              intrinsic
              style={{ fontWeight: '600', color: colors.onPrimary }}
            >
              {primaryLabel}
            </Text>
            <AppIcon
              name={step === steps.length - 1 ? 'check' : 'arrowRight'}
              size={24}
              color={colors.onPrimary}
            />
          </Pressable>
        </View>
      </View>
      <TreeDialog
        inset={40}
        standardActions
        iconSize={24}
        visible={skipDialog}
        title="暂不添加规则？"
        icon="warning"
        onClose={() => setSkipDialog(false)}
        actions={
          <>
            <MaterialButton
              minimumHeight={40}
              kind="text"
              label="仍然继续"
              onPress={finish}
            />
            <MaterialButton
              label="返回添加"
              minimumHeight={40}
              onPress={() => setSkipDialog(false)}
            />
          </>
        }
      >
        <Text variant="bodyMedium" style={{ color: colors.textSecondary }}>
          没有规则时无法搜索和播放番剧。之后也可以在规则管理中添加。
        </Text>
      </TreeDialog>
    </View>
  );
}
function ProgressPill({ active }: { active: boolean }) {
  const reduced = useReducedMotion(),
    progress = useRef(new Animated.Value(active ? 1 : 0)).current;
  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: active ? 1 : 0,
      duration: reduced ? 0 : 250,
      easing: easeInOutCubicEmphasized,
      useNativeDriver: false,
    });
    animation.start();
    return () => animation.stop();
  }, [active, progress, reduced]);
  return (
    <Animated.View
      style={{
        flex: 1,
        height: 6,
        borderRadius: 3,
        backgroundColor: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [colors.surfaceHighest, colors.primary],
        }),
      }}
    />
  );
}
function StepPage({
  step,
  width,
  height,
  loadRules,
}: {
  step: Step;
  width: number;
  height: number;
  loadRules: boolean;
}) {
  const config =
    step === 'welcome'
      ? {
          icon: 'wavingHand' as const,
          title: '欢迎来到 Kazumi',
          shape: 'sun' as const,
        }
      : step === 'mirrors'
        ? {
            icon: 'public' as const,
            title: '让连接更顺畅',
            subtitle:
              '番剧信息、规则仓库与图片默认已开启加速，可按网络情况调整。',
            shape: 'clover' as const,
          }
        : step === 'rules'
          ? {
              icon: 'extension' as const,
              title: '添加番剧来源',
              subtitle:
                '规则决定从哪些站点搜索和播放番剧，添加至少一条即可开始观看。',
              shape: 'flower' as const,
            }
          : {
              icon: 'update' as const,
              title: '以你的方式更新',
              subtitle: '选择适合你的更新来源，让 Kazumi 保持最新。',
              shape: 'cookie' as const,
            };
  return (
    <StepLayout {...config} width={width} height={height}>
      {step === 'welcome' ? (
        <View
          style={{
            padding: 24,
            borderRadius: 24,
            backgroundColor: colors.surface,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <AppIcon name="description" size={24} color={colors.primary} />
            <Text
              variant="titleLarge"
              style={{ flex: 1, color: colors.text, fontWeight: '600' }}
            >
              免责声明
            </Text>
          </View>
          <View style={{ height: 20 }} />
          {disclaimer
            .trim()
            .split('\n')
            .map((paragraph, index) => (
              <Text
                key={index}
                variant="bodyMedium"
                style={{
                  color: colors.text,
                  lineHeight: 23.8,
                  marginBottom: 12,
                }}
              >
                {paragraph.trim()}
              </Text>
            ))}
        </View>
      ) : step === 'mirrors' ? (
        <>
          <NetworkMirrorSettings />
          <Hint text="可在「设置 → 网络设置」中调整。" />
        </>
      ) : step === 'rules' ? (
        loadRules ? (
          <PluginCatalog onboarding />
        ) : null
      ) : (
        <View
          style={{
            padding: 24,
            borderRadius: 24,
            backgroundColor: colors.surface,
          }}
        >
          <Text
            variant="titleLarge"
            style={{ color: colors.text, fontWeight: '700' }}
          >
            红糖云服
          </Text>
          <Text
            variant="bodyMedium"
            style={{
              marginTop: 8,
              color: colors.textSecondary,
              lineHeight: 21,
            }}
          >
            此版本通过红糖云服获取更新。
          </Text>
          <Hint text="独立 APK 的 GitHub 与 F-Droid 更新需要原生应用支持。" />
        </View>
      )}
    </StepLayout>
  );
}
function StepLayout({
  title,
  subtitle,
  icon,
  shape,
  children,
  width,
  height,
}: {
  title: string;
  subtitle?: string;
  icon: AppIconName;
  shape: 'sun' | 'cookie' | 'clover' | 'flower';
  children: ReactNode;
  width: number;
  height: number;
}) {
  const { fontScale } = useWindowDimensions();
  const wide = width >= 840 && height >= 480 && fontScale <= 1.5,
    compact = (height > 0 && height < 400) || fontScale > 1.5;
  const foreground =
    shape === 'clover'
      ? colors.onTertiaryContainer
      : shape === 'cookie'
        ? colors.onSecondaryContainer
        : colors.onPrimaryContainer;
  const background =
    shape === 'clover'
      ? colors.tertiaryContainer
      : shape === 'cookie'
        ? colors.secondaryContainer
        : colors.primarySoft;
  const text = (
    <View style={compact && !wide ? { flex: 1 } : undefined}>
      <Text
        variant={
          wide ? 'displaySmall' : compact ? 'headlineSmall' : 'headlineLarge'
        }
        accessibilityRole="header"
        style={{
          color: colors.text,
          fontWeight: '700',
          lineHeight: (wide ? 36 : compact ? 24 : 32) * 1.2,
        }}
      >
        {title}
      </Text>
      {subtitle ? (
        <Text
          variant="bodyLarge"
          style={{
            marginTop: compact && !wide ? 8 : 12,
            color: colors.textSecondary,
            lineHeight: 24,
          }}
        >
          {subtitle}
        </Text>
      ) : null}
    </View>
  );
  const intro = (
    <View
      style={{
        flexDirection: compact && !wide ? 'row' : 'column',
        alignItems: 'flex-start',
        gap: compact && !wide ? 16 : 24,
        marginBottom: wide ? 0 : compact ? 24 : 28,
      }}
    >
      <StateIconBadge
        icon={icon}
        shape={shape}
        size={compact && !wide ? 48 : 88}
        iconSize={compact && !wide ? (36 * 48) / 88 : 36}
        background={background}
        foreground={foreground}
      />
      {text}
    </View>
  );
  const content = (
    <ScrollView
      keyboardDismissMode="on-drag"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingTop: 20, paddingBottom: 24 }}
      style={{ flex: 1 }}
    >
      {!wide ? intro : null}
      {children}
    </ScrollView>
  );
  return wide ? (
    <View style={{ flex: 1, flexDirection: 'row', gap: 48 }}>
      <ScrollView
        style={{ width: width * 0.34, flexGrow: 0 }}
        contentContainerStyle={{ paddingTop: 40, paddingBottom: 24 }}
      >
        {intro}
      </ScrollView>
      {content}
    </View>
  ) : (
    content
  );
}
function Hint({ text }: { text: string }) {
  return (
    <View
      style={{
        paddingHorizontal: 8,
        paddingVertical: 16,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
      }}
    >
      <AppIcon name="info" size={20} />
      <Text
        variant="bodyMedium"
        style={{ flex: 1, color: colors.textSecondary, lineHeight: 21 }}
      >
        {text}
      </Text>
    </View>
  );
}
