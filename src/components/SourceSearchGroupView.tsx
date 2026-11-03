import { useEffect, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import Animated, {
  Easing,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { MaterialButton } from '@/components/MaterialUi';
import { SourceState } from '@/components/SourceState';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import type { SourceSearchGroup } from '@/services/source-search';
import type { SearchItem } from '@/collector/models/search-item';
import { colors, useThemeColors } from '@/theme/colors';

export type SourceDisplay = 'collapsed' | 'preview' | 'expanded';
export type SourceGroupState = Omit<SourceSearchGroup, 'status'> & {
  status: SourceSearchGroup['status'] | 'pending';
};
const curve = Easing.bezier(0.645, 0.045, 0.355, 1);

export function SourceSearchGroupView({
  group,
  defaultKeyword,
  display,
  menu,
  onDisplay,
  onSearch,
  onAlias,
  onRetry,
  onVerify,
  onBrowser,
  onPlay,
  onHeaderLayout,
  onCollapseFooter,
}: {
  group: SourceGroupState;
  defaultKeyword: string;
  display: SourceDisplay;
  menu: ReactNode;
  onDisplay: (display: SourceDisplay) => void;
  onSearch: () => void;
  onAlias: () => void;
  onRetry: () => void;
  onVerify: () => void;
  onBrowser: () => void;
  onPlay: (result: SearchItem) => void;
  onHeaderLayout: (y: number) => void;
  onCollapseFooter: () => void;
}) {
  useThemeColors();
  const reduced = useReducedMotion(),
    collapsed = display === 'collapsed';
  const results =
    group.status === 'success' ? (group.response?.data ?? []) : [];
  const hasResults = results.length > 0;
  const status =
    group.status === 'pending'
      ? '检索中…'
      : group.status === 'error'
        ? '检索失败'
        : group.status === 'captcha'
          ? '需要验证'
          : hasResults
            ? `${results.length} 个结果`
            : '无结果';
  const rotate = useSharedValue(collapsed ? 0 : 180);
  useEffect(() => {
    rotate.value = withTiming(collapsed ? 0 : 180, {
      duration: reduced ? 0 : 250,
      easing: curve,
    });
  }, [collapsed, reduced, rotate]);
  const chevron = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotate.value}deg` }],
  }));
  return (
    <Animated.View
      layout={
        reduced ? undefined : LinearTransition.duration(250).easing(curve)
      }
      style={{ marginBottom: 12 }}
      onLayout={event => onHeaderLayout(event.nativeEvent.layout.y)}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`来源规则：${group.pluginName}，${status}`}
          accessibilityState={{ expanded: !collapsed }}
          onPress={() => onDisplay(collapsed ? 'preview' : 'collapsed')}
          style={({ pressed }) => ({
            flex: 1,
            minHeight: 48,
            paddingLeft: 12,
            paddingRight: 4,
            paddingVertical: 8,
            borderRadius: 16,
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: pressed ? colors.text + '14' : 'transparent',
          })}
        >
          <FlutterText
            variant="labelLarge"
            style={{ flex: 1, color: colors.textSecondary }}
          >
            {group.pluginName}
          </FlutterText>
          <FlutterLabel
            variant="labelMedium"
            style={{ marginLeft: 8, color: colors.textSecondary }}
          >
            {status}
          </FlutterLabel>
          <Animated.View style={[{ marginLeft: 8 }, chevron]}>
            <AppIcon name="expandMore" size={20} color={colors.textSecondary} />
          </Animated.View>
        </Pressable>
        {menu}
      </View>
      {!collapsed ? (
        <>
          {group.keyword !== defaultKeyword ? (
            <FlutterText
              variant="bodySmall"
              style={{
                paddingHorizontal: 12,
                paddingBottom: 8,
                color: colors.textSecondary,
              }}
            >
              检索词：{group.keyword}
            </FlutterText>
          ) : null}
          <Animated.View
            layout={
              reduced ? undefined : LinearTransition.duration(250).easing(curve)
            }
            style={{ overflow: 'hidden' }}
          >
            {hasResults ? (
              <>
                {(display === 'expanded' ? results : results.slice(0, 1)).map(
                  (result, index) => (
                    <SplitRow
                      key={result.src}
                      top={index === 0 ? 24 : 4}
                      bottom={results.length === 1 ? 24 : 4}
                      label={`播放 ${result.name}，来源 ${group.pluginName}`}
                      onPress={() => onPlay(result)}
                      styleGap={index ? 4 : 0}
                    >
                      <View
                        style={{
                          minHeight: 64,
                          paddingHorizontal: 16,
                          paddingVertical: 14,
                          flexDirection: 'row',
                          alignItems: 'center',
                        }}
                      >
                        <FlutterText
                          variant="bodyLarge"
                          style={{ flex: 1, color: colors.text }}
                        >
                          {result.name}
                        </FlutterText>
                        <View style={{ marginLeft: 16 }}>
                          <AppIcon
                            name="play"
                            size={24}
                            color={colors.primary}
                          />
                        </View>
                      </View>
                    </SplitRow>
                  ),
                )}
                {results.length > 1 ? (
                  <SplitRow
                    top={4}
                    bottom={24}
                    styleGap={4}
                    label={
                      display === 'expanded'
                        ? '收起全部条目'
                        : `展开全部 ${results.length} 个结果`
                    }
                    onPress={() =>
                      display === 'expanded'
                        ? onCollapseFooter()
                        : onDisplay('expanded')
                    }
                  >
                    <View
                      style={{
                        minHeight: 48,
                        paddingHorizontal: 16,
                        paddingVertical: 12,
                        flexDirection: 'row',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: 8,
                      }}
                    >
                      <FlutterText
                        variant="labelLarge"
                        style={{
                          flexShrink: 1,
                          textAlign: 'center',
                          color: colors.primary,
                        }}
                      >
                        {display === 'expanded'
                          ? '收起全部条目'
                          : `展开全部 ${results.length} 个结果`}
                      </FlutterText>
                      <AppIcon
                        name={
                          display === 'expanded' ? 'unfoldLess' : 'expandMore'
                        }
                        size={20}
                        color={colors.primary}
                      />
                    </View>
                  </SplitRow>
                ) : null}
              </>
            ) : (
              <SplitRow top={24} bottom={24}>
                {group.status === 'pending' ? (
                  <View
                    style={{
                      minHeight: 64,
                      paddingHorizontal: 16,
                      paddingVertical: 14,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                    }}
                  >
                    <FlutterLoadingIndicator
                      size={20}
                      accessibilityLabel="正在检索"
                    />
                    <FlutterText variant="bodyMedium" style={{ flex: 1 }}>
                      正在检索…
                    </FlutterText>
                  </View>
                ) : group.status === 'captcha' || group.status === 'error' ? (
                  <SourceIssue
                    verification={group.status === 'captcha'}
                    onRetry={onRetry}
                    onVerify={onVerify}
                    onBrowser={onBrowser}
                  />
                ) : (
                  <SourceState
                    title="没有找到匹配结果"
                    icon="searchOff"
                    compact
                    actions={
                      <>
                        <MaterialButton
                          kind="tonal"
                          label="修改检索词"
                          minimumHeight={40}
                          onPress={onSearch}
                        />
                        <MaterialButton
                          kind="text"
                          label="使用别名"
                          minimumHeight={40}
                          onPress={onAlias}
                        />
                      </>
                    }
                  />
                )}
              </SplitRow>
            )}
          </Animated.View>
        </>
      ) : null}
    </Animated.View>
  );
}
function SplitRow({
  top,
  bottom,
  onPress,
  label,
  children,
  styleGap = 0,
}: {
  top: number;
  bottom: number;
  onPress?: () => void;
  label?: string;
  children: ReactNode;
  styleGap?: number;
}) {
  const reduced = useReducedMotion(),
    press = useSharedValue(0);
  const animated = useAnimatedStyle(() => ({
    borderTopLeftRadius: top + (24 - top) * press.value,
    borderTopRightRadius: top + (24 - top) * press.value,
    borderBottomLeftRadius: bottom + (24 - bottom) * press.value,
    borderBottomRightRadius: bottom + (24 - bottom) * press.value,
  }));
  return (
    <Animated.View
      style={[
        {
          backgroundColor: colors.surface,
          overflow: 'hidden',
          marginTop: styleGap,
        },
        animated,
      ]}
    >
      <Pressable
        accessible={!!onPress}
        accessibilityRole={onPress ? 'button' : undefined}
        accessibilityLabel={label}
        onPress={onPress}
        onPressIn={() => {
          press.value = withTiming(1, {
            duration: reduced ? 0 : 250,
            easing: curve,
          });
        }}
        onPressOut={() => {
          press.value = withTiming(0, {
            duration: reduced ? 0 : 250,
            easing: curve,
          });
        }}
        style={({ pressed }) => ({
          backgroundColor:
            pressed && onPress ? colors.text + '14' : 'transparent',
        })}
      >
        {children}
      </Pressable>
    </Animated.View>
  );
}
function SourceIssue({
  verification,
  onRetry,
  onVerify,
  onBrowser,
}: {
  verification: boolean;
  onRetry: () => void;
  onVerify: () => void;
  onBrowser: () => void;
}) {
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
        <View style={{ marginTop: 2 }}>
          <AppIcon
            name={verification ? 'verifiedUser' : 'errorOutline'}
            size={20}
            color={verification ? colors.textSecondary : colors.danger}
          />
        </View>
        <View style={{ flex: 1 }}>
          <FlutterText variant="bodyMedium" style={{ fontWeight: '500' }}>
            {verification ? '需要验证' : '检索失败'}
          </FlutterText>
          <FlutterText
            variant="bodySmall"
            style={{ marginTop: 2, color: colors.textSecondary }}
          >
            {verification
              ? '完成网站验证后继续检索。'
              : '可以重试，或打开网站检查是否可用。'}
          </FlutterText>
        </View>
      </View>
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          columnGap: 8,
          rowGap: 4,
          marginTop: 8,
        }}
      >
        <MaterialButton
          kind="tonal"
          minimumHeight={40}
          label={verification ? '进行验证' : '重试'}
          onPress={verification ? onVerify : onRetry}
        />
        <MaterialButton
          kind="text"
          minimumHeight={40}
          label="打开网站"
          onPress={onBrowser}
        />
      </View>
    </View>
  );
}
