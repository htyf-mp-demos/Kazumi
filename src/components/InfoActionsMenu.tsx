import { showSourceMessage } from '@/services/source-toast';
import { useActionMenuAnchor } from '@/hooks/useActionMenuAnchor';
import { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, useWindowDimensions } from 'react-native';
import jssdk from '@htyf-mp/js-sdk';
import { AppIcon } from '@/components/AppIcon';
import { MaterialMenu } from '@/components/MaterialMenu';

import { PageOverlay } from '@/components/PageOverlay';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import {
  coverFileName,
  coverUrl,
  exportCoverPng,
} from '@/services/cover-export';
import { log } from '@/services/logger';
import { type BangumiItem } from '@/types/bangumi';
import { colors, useThemeColors } from '@/theme/colors';

/** Source InfoActionsMenu, including actual image/clipboard/browser outcomes. */
export function InfoActionsMenu({ item }: { item: BangumiItem }) {
  useThemeColors();
  const { ref, anchor, toggle, close } = useActionMenuAnchor();
  const alive = useRef(true),
    saving = useRef(false);
  const [busy, setBusy] = useState(false);
  const dimensions = useWindowDimensions();
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const title = item.nameCn.trim() ? item.nameCn : item.name;
  const notify = (message: string) => {
    if (alive.current) showSourceMessage(message);
  };
  const save = async () => {
    if (saving.current) return;
    const url = coverUrl(item);
    if (!url) {
      notify('暂无封面');
      return;
    }
    saving.current = true;
    setBusy(true);
    let file: Awaited<ReturnType<typeof exportCoverPng>> | undefined;
    try {
      file = await exportCoverPng(url, coverFileName(title, item.id));
      if (!alive.current) return;
      if (!(await jssdk.saveImageToAlbum(file.uri)))
        throw Error('Gallery save failed');
      notify('已保存到相册');
    } catch (error) {
      log(`InfoActionsMenu: failed to save cover ${String(error)}`, 'warning');
      notify('封面保存失败，请重试');
    } finally {
      saving.current = false;
      if (alive.current) setBusy(false);
      if (file) void file.release().catch(() => undefined);
    }
  };
  const copy = async () => {
    try {
      await jssdk.setClipboardString(title);
      notify('标题已复制');
    } catch (error) {
      log(`InfoActionsMenu: failed to copy title ${String(error)}`, 'warning');
      notify('复制失败，请重试');
    }
  };
  const external = async () => {
    // SDK openBrowser is an in-app browser; source explicitly requests an external app.
    try {
      await Linking.openURL(`https://bangumi.tv/subject/${item.id}`);
    } catch (error) {
      log(
        `InfoActionsMenu: failed to open browser ${String(error)}`,
        'warning',
      );
      notify('无法打开浏览器');
    }
  };
  const labels = [busy ? '保存中…' : '保存封面', '复制标题', '外部打开'];
  const menuWidth = Math.max(
    144,
    ...labels.map(
      label =>
        (measureFlutterTextWidth(
          label,
          14 * dimensions.fontScale,
          500,
          0.1 * dimensions.fontScale,
        ) ?? label.length * 14 * dimensions.fontScale) + 32,
    ),
  );
  return (
    <>
      <Pressable
        ref={ref}
        collapsable={false}
        accessibilityRole="button"
        accessibilityLabel="更多操作"
        onPress={toggle}
        style={({ pressed }) => ({
          width: 48,
          height: 48,
          borderRadius: 24,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: pressed ? colors.text + '14' : 'transparent',
        })}
      >
        <AppIcon name="more" size={24} />
      </Pressable>
      {anchor ? (
        <PageOverlay>
          <MaterialMenu
            anchor={anchor}
            width={menuWidth}
            screenPadding={0}
            onClose={close}
            items={[
              { label: labels[0], disabled: busy, onPress: () => void save() },
              {
                label: labels[1],
                disabled: !title.trim(),
                onPress: () => void copy(),
              },
              { label: labels[2], onPress: () => void external() },
            ]}
          />
        </PageOverlay>
      ) : null}
    </>
  );
}
