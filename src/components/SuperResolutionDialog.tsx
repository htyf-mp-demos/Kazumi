import {
  ResolutionHint,
  ResolutionWarning,
  type HintAnchor,
} from './ResolutionHints';
import { useSourceDialogOwnership } from './SourceDialogRouteContext';
import { modes, shaders } from '@/utils/resolution-options';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { useSettingsStore } from '@/stores/settings-store';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { showSourceMessage } from '@/services/source-toast';
import { useThemeColors } from '@/theme/colors';
import type { SourceSuperResolutionMode } from '@/utils/source-player-menu';
import { SourceConnectedButtons } from './SourceConnectedButtons';
import { SourceRuleDialog } from './SourceRuleDialog';
import { AppIcon } from './AppIcon';
import { FlutterText } from './FlutterText';
import { AppText } from './AppText';
import { materialText } from '@/theme/material-text';

type Choice = { mode: SourceSuperResolutionMode; shader: 1 | 2 };
export async function showSuperResolutionDialog(
  current: () => boolean,
  pageMounted: () => boolean,
) {
  const result = await sourceDialogRoutes.show<Choice>(handle => (
    <SuperResolutionDialog onClose={choice => handle.dismiss(choice)} />
  ));
  if (!result || !pageMounted()) return;
  if (!current()) {
    showSourceMessage('播放内容已切换，本次超分辨率偏好未保存');
    return;
  }
  useSettingsStore.setState(({ settings }) => ({
    settings: {
      ...settings,
      defaultSuperResolutionMode: result.mode,
      superResolutionShader: result.shader,
    },
  }));
  if (result.mode !== 1)
    showSourceMessage('偏好已保存，当前宿主播放器不支持超分辨率着色器');
}
export function SuperResolutionDialog({
  onClose,
}: {
  onClose: (choice?: Choice) => void;
}) {
  const p = useThemeColors();
  const { width, height, fontScale } = useWindowDimensions();
  const android = Platform.OS === 'android';
  const wide = android && height < 480 && width >= 600;
  const [mode, setMode] = useState<Choice['mode']>(() => {
    const v = useSettingsStore.getState().settings.defaultSuperResolutionMode;
    return v === 2 || v === 3 ? v : 1;
  });
  const [shader, setShader] = useState<Choice['shader']>(() =>
    android && useSettingsStore.getState().settings.superResolutionShader === 2
      ? 2
      : 1,
  );
  const [help, setHelp] = useState<(HintAnchor & { hover: boolean }) | null>(
    null,
  );
  const [reading, setReading] = useState(false);
  const owns = useSourceDialogOwnership();
  const hovering = useRef<string | null>(null);
  const request = useRef(0);

  useLayoutEffect(() => {
    hovering.current = null;
    request.current++;
    setReading(false);
    setHelp(null);
  }, [width, height, fontScale, owns]);
  useEffect(() => {
    if (!help || help.hover || reading) return;
    const timer = setTimeout(
      () => setHelp(last => (last === help ? null : last)),
      5000,
    );
    return () => clearTimeout(timer);
  }, [help, reading]);
  const clearHelp = () => {
    hovering.current = null;
    request.current++;
    setReading(false);
    setHelp(null);
  };
  const showHelp = (
    title: string,
    target: Pick<View, 'measureInWindow'>,
    hover: boolean,
  ) => {
    clearHelp();
    if (!hover && help?.title === title && !help.hover) return;
    hovering.current = hover ? title : null;
    const id = request.current;
    target.measureInWindow((x, y, width, height) => {
      if (id === request.current && owns() && width > 0 && height > 0)
        setHelp({ title, x, y, width, height, hover });
    });
  };
  const header = (title: string) => (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        marginBottom: 8,
      }}
    >
      <AppText
        numberOfLines={1}
        style={[materialText.titleSmall, { color: p.primary, flexShrink: 1 }]}
      >
        {title}
      </AppText>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title + '说明'}
        accessibilityState={{ expanded: help?.title === title }}
        onHoverIn={event => showHelp(title, event.currentTarget, true)}
        onHoverOut={() => {
          if (hovering.current === title) clearHelp();
        }}
        onPress={event => showHelp(title, event.currentTarget, false)}
        style={{
          width: 32,
          height: 32,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon name="helpOutlineRounded" size={18} color={p.textSecondary} />
      </Pressable>
    </View>
  );
  return (
    <>
      <SourceRuleDialog
        variant="resolution"
        title="超分辨率"
        onBodyScroll={clearHelp}
        contentPaddingTop={20}
        iconContent={
          <View
            style={{
              height: 56,
              width: 56,
              borderRadius: 20,
              backgroundColor: p.primarySoft,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon name="sparkles" size={28} color={p.onPrimaryContainer} />
          </View>
        }
        onClose={() => onClose()}
        actions={[
          {
            label: '取消',
            kind: 'text',
            stateAction: true,
            onPress: () => onClose(),
          },
          {
            label: '应用',
            kind: 'filled',
            stateAction: true,
            onPress: () => onClose({ mode, shader }),
          },
        ]}
      >
        <View
          style={{
            flexDirection: wide ? 'row' : 'column',
            gap: wide ? 24 : 20,
          }}
        >
          <View style={{ flex: wide ? 1 : undefined }}>
            {header('档位')}
            <SourceConnectedButtons<Choice['mode']>
              segments={modes}
              selected={mode}
              onSelected={value => {
                clearHelp();
                setMode(value);
              }}
              color={p.surfaceHighest}
            />
            <ResolutionWarning
              visible={mode === 3}
              text="图形性能不足时可能卡顿"
            />
          </View>
          {android ? (
            <View style={{ flex: wide ? 1 : undefined }}>
              {header('着色器')}
              <SourceConnectedButtons<Choice['shader']>
                segments={shaders}
                selected={shader}
                onSelected={value => {
                  clearHelp();
                  setShader(value);
                }}
                color={p.surfaceHighest}
              />
              <ResolutionWarning
                visible={shader === 2}
                text="仅较新的 Android 设备支持"
              />
            </View>
          ) : null}
        </View>
        {mode !== 1 ? (
          <FlutterText
            variant="bodySmall"
            style={{ marginTop: 12, color: p.textSecondary }}
          >
            当前宿主仅保存偏好，无法启用超分辨率着色器。
          </FlutterText>
        ) : null}
      </SourceRuleDialog>
      {help ? (
        <ResolutionHint key={help.title} anchor={help} onReading={setReading} />
      ) : null}
    </>
  );
}
