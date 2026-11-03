import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { FlutterText as Text } from '@/components/FlutterText';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import { TreeDialog } from '@/components/MaterialUi';
import {
  accelerationLabel,
  accelerationModes,
  type AccelerationSetting,
} from '@/services/network-acceleration';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';
import type { AppIconName } from '@/components/AppIcon';
import { PageOverlay } from '@/components/PageOverlay';

const rows: {
  key: AccelerationSetting;
  title: string;
  description: string;
  icon: AppIconName;
}[] = [
  {
    key: 'bangumiAcceleration',
    title: '番剧条目加速',
    description: '番剧信息与评论',
    icon: 'repository',
  },
  {
    key: 'rulesMirror',
    title: '规则仓库加速',
    description: '规则下载与更新',
    icon: 'extension',
  },
  {
    key: 'imageAcceleration',
    title: '图片加速',
    description: '封面与头像',
    icon: 'image',
  },
];
export function NetworkMirrorSettings() {
  useThemeColors();
  const settings = useSettingsStore(s => s.settings);
  const [picker, setPicker] = useState<AccelerationSetting | null>(null);
  return (
    <>
      <SettingsGroup title="访问加速">
        {rows.map(row => (
          <SettingsItem
            key={row.key}
            title={row.title}
            description={row.description}
            icon={row.icon}
            detail
            onPress={() => setPicker(row.key)}
            value={
              <Text
                variant="bodyMedium"
                style={{
                  width: 72,
                  textAlign: 'center',
                  color: colors.textSecondary,
                }}
              >
                {accelerationLabel(row.key)}
              </Text>
            }
          />
        ))}
      </SettingsGroup>
      <AccelerationPicker
        setting={picker}
        title={rows.find(row => row.key === picker)?.title ?? ''}
        current={picker ? settings[picker] : ''}
        onClose={() => setPicker(null)}
      />
    </>
  );
}
export function AccelerationPicker({
  setting,
  title,
  current,
  onClose,
  onChanged,
}: {
  setting: AccelerationSetting | null;
  title: string;
  current: string;
  onClose: () => void;
  onChanged?: () => void;
}) {
  useThemeColors();
  return (
    <PageOverlay>
      <TreeDialog simple visible={!!setting} title={title} onClose={onClose}>
        <View style={{ marginHorizontal: -24 }}>
          {setting
            ? accelerationModes[setting].map(mode => {
                const unavailable = 'unavailable' in mode && mode.unavailable;
                const selected = current === mode.value;
                return (
                  <Pressable
                    key={mode.value}
                    accessibilityRole="radio"
                    accessibilityState={{ selected, disabled: unavailable }}
                    disabled={unavailable}
                    onPress={() => {
                      if (current === mode.value) {
                        return;
                      }
                      // All three settings accept the union selected by this typed list.
                      useSettingsStore
                        .getState()
                        .set(setting, mode.value as never);
                      onClose();
                      onChanged?.();
                    }}
                    style={({ pressed }) => ({
                      minHeight: 80,
                      paddingHorizontal: 16,
                      paddingVertical: 8,
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 16,
                      backgroundColor: pressed
                        ? colors.text + '14'
                        : 'transparent',
                      opacity: unavailable ? 0.38 : 1,
                    })}
                  >
                    <View
                      style={{
                        width: 18,
                        height: 18,
                        borderRadius: 9,
                        borderWidth: 2,
                        borderColor: selected
                          ? colors.primary
                          : colors.textSecondary,
                        alignItems: 'center',
                        justifyContent: 'center',
                        marginHorizontal: 11,
                      }}
                    >
                      {selected ? (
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
                    <View style={{ flex: 1 }}>
                      <Text variant="bodyLarge" style={{ color: colors.text }}>
                        {mode.label}
                      </Text>
                      <Text
                        variant="bodyMedium"
                        numberOfLines={1}
                        style={{ color: colors.textSecondary }}
                      >
                        {unavailable
                          ? '当前宿主暂不支持 ECH'
                          : mode.description}
                      </Text>
                    </View>
                  </Pressable>
                );
              })
            : null}
        </View>
      </TreeDialog>
    </PageOverlay>
  );
}
