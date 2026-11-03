import { showSourceMessage } from '@/services/source-toast';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { PageOverlay } from '@/components/PageOverlay';
import { MaterialButton, TreeDialog } from '@/components/MaterialUi';
import { clearImageCache, imageCacheSize } from '@/services/image-cache';
import type { RootStackParamList } from '@/navigation/types';
import { colors, useThemeColors } from '@/theme/colors';

export function StorageSettings() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const [size, setSize] = useState<number | null>(null),
    [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState(false),
    [clearing, setClearing] = useState(false);
  const live = useRef(true);
  const refresh = useCallback(async () => {
    setSize(null);
    setFailed(false);
    try {
      const bytes = await imageCacheSize();
      if (live.current) setSize(bytes);
    } catch {
      if (live.current) setFailed(true);
    }
  }, []);
  useEffect(() => {
    live.current = true;
    void refresh();
    return () => {
      live.current = false;
    };
  }, [refresh]);
  const clear = async () => {
    setConfirm(false);
    setClearing(true);
    try {
      await clearImageCache();
      if (live.current) {
        showSourceMessage('图片缓存已清除');
        await refresh();
      }
    } catch {
      if (live.current) showSourceMessage('清除失败，请稍后重试');
    } finally {
      if (live.current) setClearing(false);
    }
  };
  return (
    <>
      <SettingsGroup title="缓存">
        <SettingsItem
          title="清除图片缓存"
          description={
            clearing
              ? '正在清除…'
              : failed
                ? '统计失败'
                : size === null
                  ? '正在统计…'
                  : `${(size / 1024 / 1024).toFixed(2)} MB`
          }
          icon="imageOutline"
          detail
          valueGap={8}
          disabled={(!failed && size === null) || clearing}
          onPress={() => setConfirm(true)}
          value={
            failed && !clearing ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="重新统计"
                onPress={() => void refresh()}
                style={{
                  width: 48,
                  height: 48,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon name="refresh" size={24} />
              </Pressable>
            ) : (
              <AppIcon name="folder" size={24} color={colors.textSecondary} />
            )
          }
        />
      </SettingsGroup>
      <SettingsGroup title="诊断">
        <SettingsItem
          title="错误日志"
          icon="receipt"
          detail
          valueGap={8}
          value={
            <AppIcon
              name="chevronRight"
              size={24}
              color={colors.textSecondary}
            />
          }
          onPress={() => nav.navigate('Logs')}
        />
      </SettingsGroup>
      <PageOverlay>
        <TreeDialog
          visible={confirm}
          title="清除图片缓存？"
          icon="folder"
          iconSize={24}
          inset={40}
          standardActions
          onClose={() => setConfirm(false)}
          actions={
            <>
              <MaterialButton
                label="取消"
                kind="text"
                minimumHeight={40}
                onPress={() => setConfirm(false)}
              />
              <MaterialButton
                label="清除缓存"
                minimumHeight={40}
                onPress={() => void clear()}
              />
            </>
          }
        >
          <FlutterText variant="bodyMedium" style={{ color: colors.text }}>
            图片会在下次加载时重新下载。视频、记录和设置不会删除。
          </FlutterText>
        </TreeDialog>
      </PageOverlay>
    </>
  );
}
