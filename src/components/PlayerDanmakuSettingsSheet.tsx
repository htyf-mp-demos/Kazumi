import {
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type PropsWithChildren,
} from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { ScrollView } from 'react-native-gesture-handler';
import { AppIcon } from './AppIcon';
import { FlutterText } from './FlutterText';
import { FlutterLabel } from './FlutterLabel';
import { MaterialButton, MaterialChip } from './MaterialUi';
import { SettingsGroup, SettingsItem } from './SettingsGroup';
import {
  MaterialSlider,
  SettingsSliderTile,
  SettingsSwitchTile,
} from './SettingsControls';
import { SettingsDropdown } from './SettingsDropdown';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import { SourceSheetPager } from './SourceSheetPager';
import { sourceSheetSize } from './SourcePickerSheet';
import { useSourceDialogRoute } from './SourceDialogRouteContext';
import { DanmakuShieldEditor } from './DanmakuShieldEditor';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import {
  PlayerDanmakuCanvas,
  type PlayerDanmakuOptions,
} from '@/services/player-danmaku-canvas';
import { useSettingsStore, type AppSettings } from '@/stores/settings-store';
import { useThemeColors } from '@/theme/colors';
import {
  formatDanmakuOffsetDuration,
  formatDanmakuTimeOffset,
  normalizeDanmakuTimeOffset,
} from '@/utils/source-danmaku-offset';

type Destination = 'offset' | 'shield';
const animation = {
  forwardMs: 250,
  reverseMs: 200,
  zeroWhenReduced: true,
  nativeExit: false,
};
/** A destination is a second root route after the first pop result, as in Source. */
export async function showPlayerDanmakuSettings(canvas: PlayerDanmakuCanvas) {
  if (!canvas.isCurrent()) return;
  const destination = await sourceDialogRoutes.show<Destination>(
    handle => (
      <PlayerDanmakuSettingsSheet
        canvas={canvas}
        onClose={value => handle.dismiss(value)}
      />
    ),
    undefined,
    undefined,
    animation,
  );
  if (!canvas.isCurrent() || !destination) return;
  await sourceDialogRoutes.show(
    handle =>
      destination === 'offset' ? (
        <DanmakuTimeOffsetSheet
          canvas={canvas}
          onClose={() => handle.dismiss()}
        />
      ) : (
        <DanmakuShieldSettingsSheet
          canvas={canvas}
          onClose={() => handle.dismiss()}
        />
      ),
    undefined,
    undefined,
    animation,
  );
}
function Sheet({
  title,
  description,
  onClose,
  expanded = true,
  children,
}: PropsWithChildren<{
  title: string;
  description?: string;
  onClose: () => void;
  expanded?: boolean;
}>) {
  const palette = useThemeColors(),
    route = useSourceDialogRoute(),
    id = route?.id;
  useLayoutEffect(
    () =>
      id === undefined ? undefined : sourceDialogRoutes.setClose(id, onClose),
    [id, onClose],
  );
  return (
    <SourceRouteBottomSheet
      expanded={expanded}
      heightFactor={0.75}
      onClose={onClose}
    >
      <View style={{ paddingHorizontal: 24, paddingBottom: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <FlutterText
            variant="titleLarge"
            accessibilityRole="header"
            style={{ flex: 1, fontWeight: '700', color: palette.text }}
          >
            {title}
          </FlutterText>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="关闭"
            onPress={onClose}
            style={({ pressed }) => ({
              width: 48,
              height: 48,
              borderRadius: 24,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: pressed ? palette.text + '14' : 'transparent',
            })}
          >
            <AppIcon name="close" size={24} />
          </Pressable>
        </View>
        {description ? (
          <FlutterText
            variant="bodyMedium"
            style={{ marginTop: 4, color: palette.textSecondary }}
          >
            {description}
          </FlutterText>
        ) : null}
      </View>
      {children}
    </SourceRouteBottomSheet>
  );
}
export function PlayerDanmakuSettingsSheet({
  canvas,
  onClose,
}: {
  canvas: PlayerDanmakuCanvas;
  onClose: (destination?: Destination) => void;
}) {
  const palette = useThemeColors(),
    s = useSettingsStore(v => v.settings),
    { option } = useSyncExternalStore(canvas.subscribe, canvas.getSnapshot),
    window = useWindowDimensions(),
    route = useSourceDialogRoute();
  const [duration, setDuration] = useState(() => s.danmakuDuration);
  const current = () =>
    canvas.isCurrent() &&
    (route?.isCurrent ?? true) &&
    (route?.id === undefined || sourceDialogRoutes.current?.id === route.id) &&
    !route?.reversing;
  const persist = <K extends keyof AppSettings>(
    key: K,
    value: AppSettings[K],
  ) => useSettingsStore.getState().set(key, value);
  const apply = <K extends keyof AppSettings>(
    patch: Partial<PlayerDanmakuOptions>,
    key: K,
    value: AppSettings[K],
  ) => {
    if (current() && canvas.updateOption(patch)) persist(key, value);
  };
  return (
    <Sheet title="弹幕设置" onClose={() => onClose()}>
      <SourceSheetPager
        labels={['外观', '播放']}
        width={sourceSheetSize(window.width, window.height, 0.75).width}
        active={route?.isCurrent ?? true}
      >
        {index =>
          index === 0 ? (
            <ScrollView
              contentContainerStyle={{
                paddingHorizontal: 24,
                paddingBottom: 24,
              }}
            >
              <SettingsGroup title="显示效果">
                <SettingsSliderTile
                  title="字体大小"
                  value={option.fontSize}
                  min={10}
                  max={48}
                  valueLabel={`${Math.floor(option.fontSize)}`}
                  onChange={v =>
                    apply(
                      { fontSize: Math.floor(v) },
                      'danmakuFontSize',
                      Math.floor(v),
                    )
                  }
                />
                <SettingsSliderTile
                  title="不透明度"
                  value={option.opacity}
                  min={0.1}
                  max={1}
                  valueLabel={`${Math.round(option.opacity * 100)}%`}
                  onChange={v =>
                    apply(
                      { opacity: v },
                      'danmakuOpacity',
                      Number(v.toFixed(2)),
                    )
                  }
                />
                <SettingsSliderTile
                  title="显示区域"
                  value={option.area}
                  min={0}
                  max={1}
                  divisions={8}
                  valueLabel={`${Math.round(option.area * 100)}%`}
                  onChange={v => apply({ area: v }, 'danmakuArea', v)}
                />
                <SettingsSliderTile
                  title="行间距"
                  value={option.lineHeight}
                  min={0}
                  max={3}
                  divisions={30}
                  valueLabel={option.lineHeight.toFixed(1)}
                  onChange={v =>
                    apply(
                      { lineHeight: Number(v.toFixed(1)) },
                      'danmakuLineHeight',
                      Number(v.toFixed(1)),
                    )
                  }
                />
              </SettingsGroup>
              <View style={{ marginTop: 24, gap: 8 }}>
                <FlutterText
                  variant="titleSmall"
                  style={{
                    marginLeft: 16,
                    color: palette.primary,
                    fontWeight: '600',
                  }}
                >
                  弹幕类型
                </FlutterText>
                <View
                  style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}
                >
                  <MaterialChip
                    label="滚动"
                    selected={!option.hideScroll}
                    onPress={() =>
                      apply(
                        { hideScroll: !option.hideScroll },
                        'danmakuScroll',
                        option.hideScroll,
                      )
                    }
                  />
                  <MaterialChip
                    label="顶部"
                    selected={!option.hideTop}
                    onPress={() =>
                      apply(
                        { hideTop: !option.hideTop },
                        'danmakuTop',
                        option.hideTop,
                      )
                    }
                  />
                  <MaterialChip
                    label="底部"
                    selected={!option.hideBottom}
                    onPress={() =>
                      apply(
                        { hideBottom: !option.hideBottom },
                        'danmakuBottom',
                        option.hideBottom,
                      )
                    }
                  />
                </View>
              </View>
            </ScrollView>
          ) : (
            <ScrollView
              contentContainerStyle={{
                paddingHorizontal: 24,
                paddingBottom: 24,
              }}
            >
              <SettingsGroup title="速度">
                <SettingsSliderTile
                  title="停留时间"
                  value={duration}
                  min={2}
                  max={16}
                  divisions={14}
                  valueLabel={`${Math.round(duration)} 秒`}
                  onChange={v => {
                    if (!current()) return;
                    const next = Math.round(v);
                    setDuration(next);
                    persist('danmakuDuration', next);
                    canvas.updateSpeed();
                  }}
                />
                <SettingsSwitchTile
                  title="跟随视频倍速"
                  value={s.danmakuFollowSpeed}
                  onChange={v => {
                    if (!current()) return;
                    persist('danmakuFollowSpeed', v);
                    canvas.updateSpeed();
                  }}
                />
              </SettingsGroup>
              <View style={{ height: 24 }} />
              <SettingsGroup title="校准与过滤">
                <SettingsDropdown
                  title="简繁转换"
                  icon="translate"
                  description="下次联网加载弹幕时生效，已缓存弹幕保留下载时的文字"
                  value={s.danmakuChConvert}
                  options={[
                    { value: 0, label: '不转换' },
                    { value: 1, label: '转为简体' },
                    { value: 2, label: '转为繁体' },
                  ]}
                  onChange={v => {
                    if (current()) persist('danmakuChConvert', v);
                  }}
                />
                <SettingsItem
                  title="时间校准"
                  icon="sync"
                  detail
                  description={formatDanmakuTimeOffset(
                    normalizeDanmakuTimeOffset(s.danmakuTimeOffset),
                  )}
                  onPress={() => {
                    if (current()) onClose('offset');
                  }}
                />
                <SettingsItem
                  title="屏蔽规则"
                  icon="filter"
                  detail
                  description="关键词与正则表达式"
                  onPress={() => {
                    if (current()) onClose('shield');
                  }}
                />
              </SettingsGroup>
            </ScrollView>
          )
        }
      </SourceSheetPager>
    </Sheet>
  );
}
export function DanmakuTimeOffsetSheet({
  canvas,
  onClose,
}: {
  canvas: PlayerDanmakuCanvas;
  onClose: () => void;
}) {
  const palette = useThemeColors(),
    route = useSourceDialogRoute();
  const initial = useRef(
      useSettingsStore.getState().settings.danmakuTimeOffset,
    ),
    [offset, setOffset] = useState(() =>
      normalizeDanmakuTimeOffset(initial.current),
    ),
    value = useRef(offset);
  const current = () =>
    canvas.isCurrent() &&
    (route?.isCurrent ?? true) &&
    (route?.id === undefined || sourceDialogRoutes.current?.id === route.id) &&
    !route?.reversing;
  useLayoutEffect(() => {
    if (offset === initial.current || !canvas.isCurrent()) return;
    useSettingsStore.getState().set('danmakuTimeOffset', offset);
    const frame = requestAnimationFrame(() => {
      if (canvas.isCurrent()) canvas.invalidate();
    });
    return () => cancelAnimationFrame(frame);
    // Source initState runs once; later input callbacks own persistence.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canvas]);
  const update = (raw: number) => {
    const next = normalizeDanmakuTimeOffset(raw);
    if (!current() || next === value.current) return;
    value.current = next;
    setOffset(next);
    useSettingsStore.getState().set('danmakuTimeOffset', next);
    canvas.invalidate();
  };
  return (
    <Sheet
      title="弹幕时间校准"
      description="弹幕出现太早就延后，太晚就提前。"
      expanded={false}
      onClose={onClose}
    >
      <ScrollView
        style={{ flexShrink: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 24,
          paddingBottom: 24,
          alignItems: 'center',
        }}
      >
        <View
          style={{
            alignSelf: 'stretch',
            backgroundColor: palette.surface,
            borderRadius: 24,
            padding: 16,
            overflow: 'hidden',
          }}
        >
          <FlutterLabel
            variant="labelLarge"
            style={{ textAlign: 'center', color: palette.textSecondary }}
          >
            {offset === 0 ? '与视频同步' : offset > 0 ? '延后' : '提前'}
          </FlutterLabel>
          <View
            style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center' }}
          >
            <OffsetButton
              label="提前 1 秒"
              disabled={offset <= -180}
              onPress={() => update(value.current - 1)}
              minus
            />
            <FlutterText
              variant="displaySmall"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={{
                flex: 1,
                textAlign: 'center',
                fontVariant: ['tabular-nums'],
                color: palette.text,
              }}
            >
              {formatDanmakuOffsetDuration(offset)}
            </FlutterText>
            <OffsetButton
              label="延后 1 秒"
              disabled={offset >= 180}
              onPress={() => update(value.current + 1)}
            />
          </View>
          <View style={{ height: 16 }} />
          <MaterialSlider
            value={offset}
            min={-180}
            max={180}
            divisions={36}
            label={formatDanmakuTimeOffset(offset)}
            onChange={update}
          />
          <View
            style={{ flexDirection: 'row', justifyContent: 'space-between' }}
          >
            <FlutterLabel variant="labelSmall">提前 3 分钟</FlutterLabel>
            <FlutterLabel variant="labelSmall">延后 3 分钟</FlutterLabel>
          </View>
        </View>
        <View style={{ height: 12 }} />
        <MaterialButton
          label="恢复同步"
          kind="text"
          disabled={offset === 0}
          onPress={() => update(0)}
        />
      </ScrollView>
    </Sheet>
  );
}
function OffsetButton({
  label,
  disabled,
  onPress,
  minus = false,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  minus?: boolean;
}) {
  const p = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={{
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          backgroundColor: disabled ? p.text + '1f' : p.secondaryContainer,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {minus ? (
          <View
            style={{
              width: 14,
              height: 2,
              borderRadius: 1,
              backgroundColor: disabled
                ? p.text + '61'
                : p.onSecondaryContainer,
            }}
          />
        ) : (
          <AppIcon
            name="add"
            size={24}
            color={disabled ? p.text + '61' : p.onSecondaryContainer}
          />
        )}
      </View>
    </Pressable>
  );
}
export function DanmakuShieldSettingsSheet({
  canvas,
  onClose,
}: {
  canvas: PlayerDanmakuCanvas;
  onClose: () => void;
}) {
  const route = useSourceDialogRoute();
  const canEdit = () =>
    canvas.isCurrent() &&
    (route?.isCurrent ?? true) &&
    !route?.reversing &&
    (route?.id === undefined || sourceDialogRoutes.current?.id === route.id);
  return (
    <Sheet title="屏蔽规则" onClose={onClose}>
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
      >
        <DanmakuShieldEditor canEdit={canEdit} />
      </ScrollView>
    </Sheet>
  );
}
