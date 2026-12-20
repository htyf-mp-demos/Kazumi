import { showSourceMessage } from '@/services/source-toast';
import { useState } from 'react';
import { Platform, TextInput, View, useWindowDimensions } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import type { RootStackParamList } from '@/navigation/types';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import {
  SettingsSliderTile,
  SettingsSwitchTile,
} from '@/components/SettingsControls';
import { SettingsDropdown } from '@/components/SettingsDropdown';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon, type AppIconName } from '@/components/AppIcon';
import { MaterialButton, TreeDialog } from '@/components/MaterialUi';
import { PageOverlay } from '@/components/PageOverlay';
import { useSettingsStore, type AppSettings } from '@/stores/settings-store';
import {
  lowMemoryEnabled,
  memoryModes,
  memoryStatus,
  useMeteredNetwork,
} from '@/services/playback-policy';
import { colors, useThemeColors } from '@/theme/colors';
import { measureFlutterTextWidth } from '@/services/flutter-font';

const speedLabel = (value: number) =>
  `${Number.isInteger(value) ? value.toFixed(1) : value}x`;

export function PlayerSettings() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const s = useSettingsStore(state => state.settings),
    set = useSettingsStore(state => state.set);
  const metered = useMeteredNetwork();
  const memoryDescription = `${memoryStatus(s.lowMemoryPolicy, metered)}${
    Platform.OS === 'android' ? '，当前视频缓存设置下次播放生效' : ''
  }`;
  const [dialog, setDialog] = useState<'memory' | 'skip' | 'reset' | null>(
    null,
  );
  const [input, setInput] = useState('');
  const [inputFocused, setInputFocused] = useState(false);
  const { fontScale } = useWindowDimensions();
  const toggle = (
    key:
      | 'backgroundPlayback'
      | 'playResume'
      | 'autoPlayNext'
      | 'forceAdBlocker'
      | 'brightnessVolumeGesture'
      | 'privateMode'
      | 'showPlayerError'
      | 'playerDisableAnimations',
    title: string,
    description: string,
    icon: AppIconName,
  ) => (
    <SettingsSwitchTile
      title={title}
      description={description}
      icon={icon}
      value={s[key]}
      onChange={value => set(key, value)}
    />
  );
  // TODO(htyf-native): mpv decoder/logging and auto PiP need host APIs (N3/N7).
  // Online HLS filtering still needs a player transport that can apply it.
  const unavailable = (
    title: string,
    description: string | undefined,
    icon: AppIconName,
    value = false,
  ) => (
    <SettingsSwitchTile
      title={title}
      description={description}
      icon={icon}
      value={value}
      disabled
      onChange={() => undefined}
    />
  );
  const openSkip = () => {
    setInput('');
    setDialog('skip');
  };
  const confirmSkip = () => {
    const value = input ? Number(input) : NaN;
    if (!Number.isSafeInteger(value)) {
      showSourceMessage('请输入数字');
      return;
    }
    if (value <= 0) {
      showSourceMessage('请输入大于0的数字');
      return;
    }
    set('buttonSkipTime', value);
    setDialog(null);
  };
  return (
    <>
      <SettingsGroup title="解码与渲染">
        {unavailable('硬件解码', undefined, 'memory', true)}
        <SettingsItem
          title="硬件解码器"
          description="仅在硬件解码启用时生效"
          icon="developerBoard"
          detail
          onPress={() => nav.push('SettingsDetail', { category: 'decoder' })}
        />
        {Platform.OS === 'android' ? (
          <SettingsItem
            title="视频渲染器"
            description="选择视频输出方式"
            icon="tv"
            detail
            onPress={() => nav.push('SettingsDetail', { category: 'renderer' })}
          />
        ) : null}
        <SettingsItem
          title="低内存模式"
          description={memoryDescription}
          icon="dataSaver"
          detail
          valueGap={12}
          onPress={() => setDialog('memory')}
          value={
            <View
              style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
            >
              <FlutterText
                variant="bodyMedium"
                intrinsic
                style={{ color: colors.textSecondary }}
              >
                {memoryModes.find(mode => mode.value === s.lowMemoryPolicy)
                  ?.label ?? '跟随网络'}
              </FlutterText>
              <AppIcon name="chevronRight" size={24} />
            </View>
          }
        />
        {Platform.OS === 'android'
          ? unavailable(
              '低延迟音频',
              '启用OpenSLES音频输出以降低延时',
              'graphicEq',
            )
          : null}
        <SettingsItem
          title="超分辨率"
          icon="sparkles"
          detail
          onPress={() =>
            nav.push('SettingsDetail', { category: 'super-resolution' })
          }
        />
      </SettingsGroup>
      <SettingsGroup title="播放行为">
        {toggle(
          'backgroundPlayback',
          '后台播放',
          '应用退到后台或熄屏时继续播放音频',
          'headphones',
        )}
        {toggle('playResume', '自动跳转', '跳转到上次播放位置', 'history')}
        {toggle(
          'autoPlayNext',
          '自动连播',
          '当前视频播放完毕后自动播放下一集',
          'playlistPlay',
        )}
        {Platform.OS === 'android'
          ? unavailable('自动进入画中画', '切到后台时，自动进入画中画', 'pip')
          : null}
        {toggle('forceAdBlocker', '广告过滤', '强制过滤下载的 HLS 广告；在线播放暂不支持', 'block')}
        {toggle(
          'playerDisableAnimations',
          '禁用动画',
          '禁用播放器内的过渡动画',
          'animation',
        )}
        {toggle(
          'brightnessVolumeGesture',
          '滑动手势',
          '竖向滑动调节音量和亮度',
          'gestureVertical',
        )}
        {toggle('privateMode', '隐身模式', '不保留观看记录', 'visibilityOff')}
      </SettingsGroup>
      <SettingsGroup title="诊断">
        {toggle(
          'showPlayerError',
          '错误提示',
          '显示播放器内部错误提示',
          'errorOutline',
        )}
        {unavailable('调试模式', '记录播放器内部日志', 'bug')}
        <SettingsDropdown
          title="日志等级"
          fallbackLabel="???"
          description="播放器内部日志等级"
          icon="receipt"
          value={2}
          options={[
            { value: 0, label: '错误' },
            { value: 1, label: '警告' },
            { value: 2, label: '简略' },
            { value: 3, label: '详细' },
          ]}
          onChange={() => undefined}
          disabled
        />
      </SettingsGroup>
      <SettingsGroup title="播放参数">
        <SettingsSliderTile
          title="默认倍速"
          icon="speed"
          min={0.25}
          max={3}
          divisions={11}
          value={s.defaultPlaySpeed}
          valueLabel={speedLabel(s.defaultPlaySpeed)}
          onChange={value => set('defaultPlaySpeed', value)}
        />
        <SettingsSliderTile
          title="长按倍速"
          description="长按屏幕或按住方向键时的倍速"
          icon="forward"
          min={1.25}
          max={3}
          divisions={7}
          value={s.defaultShortcutForwardPlaySpeed}
          valueLabel={speedLabel(s.defaultShortcutForwardPlaySpeed)}
          onChange={value => set('defaultShortcutForwardPlaySpeed', value)}
        />
        <SettingsSliderTile
          title="方向键跳转"
          description="左右方向键的快进/快退秒数"
          icon="swap"
          min={0}
          max={15}
          divisions={15}
          value={s.arrowKeySkipTime}
          valueLabel={`${s.arrowKeySkipTime} 秒`}
          onChange={value => set('arrowKeySkipTime', value)}
        />
        <SettingsItem
          title="跳过时长"
          description="顶栏跳过按钮的秒数"
          icon="skipNext"
          detail
          valueGap={12}
          onPress={openSkip}
          value={
            <FlutterText
              variant="bodyMedium"
              intrinsic
              style={{ color: colors.textSecondary }}
            >{`${s.buttonSkipTime} 秒`}</FlutterText>
          }
        />
        <SettingsSliderTile
          title="控制栏消失时间"
          description="播放控制器自动隐藏前的停留时长"
          icon="timer"
          min={1}
          max={10}
          divisions={18}
          value={Math.min(
            10,
            Math.max(1, s.playerControllerLayerDisappearTime / 1000),
          )}
          valueLabel={`${Math.min(10, Math.max(1, s.playerControllerLayerDisappearTime / 1000))} 秒`}
          onChange={value =>
            set('playerControllerLayerDisappearTime', Math.round(value * 1000))
          }
        />
        <SettingsDropdown<AppSettings['defaultAspectRatioType']>
          title="默认视频比例"
          icon="aspectRatio"
          value={s.defaultAspectRatioType}
          options={[
            { value: 'contain', label: '自动' },
            { value: 'cover', label: '裁切填充' },
            { value: 'stretch', label: '拉伸填充' },
            { value: '4:3', label: '4:3' },
          ]}
          onChange={value => set('defaultAspectRatioType', value)}
        />
      </SettingsGroup>
      <SettingsGroup>
        <SettingsItem
          title="恢复默认设置"
          description="将播放相关设置恢复为默认值"
          icon="restore"
          detail
          onPress={() => setDialog('reset')}
        />
      </SettingsGroup>
      <PageOverlay>
        <TreeDialog
          visible={dialog === 'memory'}
          title="低内存模式"
          inset={40}
          standardActions
          onClose={() => setDialog(null)}
          actions={
            <MaterialButton
              label="取消"
              kind="text"
              minimumHeight={40}
              onPress={() => setDialog(null)}
            />
          }
        >
          <View style={{ gap: 16 }}>
            <View
              accessibilityLiveRegion="polite"
              style={{
                padding: 16,
                borderRadius: 16,
                backgroundColor: lowMemoryEnabled(s.lowMemoryPolicy, metered)
                  ? colors.secondaryContainer
                  : colors.surfaceHighest,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <AppIcon
                name={
                  lowMemoryEnabled(s.lowMemoryPolicy, metered)
                    ? 'dataSaver'
                    : 'dataUsage'
                }
                size={24}
                color={
                  lowMemoryEnabled(s.lowMemoryPolicy, metered)
                    ? colors.onSecondaryContainer
                    : colors.textSecondary
                }
              />
              <FlutterText
                variant="bodyMedium"
                style={{
                  flex: 1,
                  color: lowMemoryEnabled(s.lowMemoryPolicy, metered)
                    ? colors.onSecondaryContainer
                    : colors.textSecondary,
                }}
              >
                {memoryDescription}
              </FlutterText>
            </View>
            <SettingsGroup>
              {memoryModes.map(mode => (
                <SettingsItem
                  key={mode.value}
                  radio
                  checked={s.lowMemoryPolicy === mode.value}
                  title={
                    mode.value === 'auto' ? `${mode.label}（默认）` : mode.label
                  }
                  description={mode.description}
                  detail
                  valueGap={12}
                  onPress={() => {
                    set('lowMemoryPolicy', mode.value);
                    setDialog(null);
                  }}
                  value={
                    <View
                      style={{
                        width: 48,
                        height: 48,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <View
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 9,
                          borderWidth: 2,
                          borderColor:
                            s.lowMemoryPolicy === mode.value
                              ? colors.primary
                              : colors.textSecondary,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        {s.lowMemoryPolicy === mode.value ? (
                          <View
                            style={{
                              width: 9,
                              height: 9,
                              borderRadius: 4.5,
                              backgroundColor: colors.primary,
                            }}
                          />
                        ) : null}
                      </View>
                    </View>
                  }
                />
              ))}
            </SettingsGroup>
            <FlutterText
              variant="bodySmall"
              style={{ color: colors.textSecondary }}
            >
              {
                '减少缓存可降低内存占用和额外流量，网络不稳定时可能更容易缓冲。\n选择后立即生效并记住选择；跟随网络仅影响在线播放。'
              }
            </FlutterText>
          </View>
        </TreeDialog>
        <TreeDialog
          visible={dialog === 'skip'}
          title="顶部按钮快进时长"
          inset={40}
          dialogWidth={Math.max(
            280,
            (measureFlutterTextWidth('顶部按钮快进时长', 24 * fontScale) ??
              192 * fontScale) + 48,
          )}
          standardActions
          onClose={() => setDialog(null)}
          actions={
            <>
              <MaterialButton
                label="取消"
                kind="text"
                foregroundColor={colors.outline}
                minimumHeight={40}
                onPress={() => setDialog(null)}
              />
              <MaterialButton
                label="确定"
                kind="text"
                minimumHeight={40}
                onPress={confirmSkip}
              />
            </>
          }
        >
          <TextInput
            accessibilityLabel="顶部按钮快进时长"
            value={input}
            placeholder={String(s.buttonSkipTime)}
            placeholderTextColor={colors.textSecondary}
            onChangeText={value => setInput(value.replace(/\D/g, ''))}
            onFocus={() => setInputFocused(true)}
            onBlur={() => setInputFocused(false)}
            style={{
              minHeight: 56,
              paddingHorizontal: 0,
              paddingVertical: 16,
              fontSize: 16,
              fontFamily: s.useSystemFont ? undefined : 'MI_Sans_Regular',
              letterSpacing: 0.5,
              color: colors.text,
              backgroundColor: 'transparent',
              borderTopLeftRadius: 4,
              borderTopRightRadius: 4,
              borderBottomColor: inputFocused
                ? colors.primary
                : colors.textSecondary,
              borderBottomWidth: inputFocused ? 2 : 1,
            }}
          />
        </TreeDialog>
        <TreeDialog
          visible={dialog === 'reset'}
          title="恢复默认播放设置"
          inset={40}
          standardActions
          onClose={() => setDialog(null)}
          actions={
            <>
              <MaterialButton
                label="取消"
                kind="text"
                minimumHeight={40}
                onPress={() => setDialog(null)}
              />
              <MaterialButton
                label="恢复默认"
                kind="text"
                minimumHeight={40}
                onPress={() => {
                  useSettingsStore.getState().resetPlayer();
                  setDialog(null);
                  showSourceMessage('已恢复默认播放设置');
                }}
              />
            </>
          }
        >
          <FlutterText variant="bodyMedium" style={{ color: colors.text }}>
            播放设置、硬件解码器、视频渲染器和超分辨率设置将恢复为默认值。
          </FlutterText>
        </TreeDialog>
      </PageOverlay>
    </>
  );
}
