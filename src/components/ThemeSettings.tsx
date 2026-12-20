import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import {
  Hct,
  argbFromHex,
  hexFromArgb,
} from '@material/material-color-utilities';
import { SettingsGroup, SettingsItem } from '@/components/SettingsGroup';
import { SettingsDropdown } from '@/components/SettingsDropdown';
import { SettingsSwitchTile } from '@/components/SettingsControls';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { TreeDialog } from '@/components/MaterialUi';
import { PageOverlay } from '@/components/PageOverlay';
import { useSettingsStore, type AppSettings } from '@/stores/settings-store';
import type { RootStackParamList } from '@/navigation/types';
import { colors, useThemeColors } from '@/theme/colors';

const palettes = [
  ['默认', '#4caf50'],
  ['青色', '#009688'],
  ['蓝色', '#2196f3'],
  ['靛蓝色', '#3f51b5'],
  ['紫罗兰色', '#6750a4'],
  ['粉红色', '#e91e63'],
  ['黄色', '#ffeb3b'],
  ['橙色', '#ff9800'],
  ['深橙色', '#ff5722'],
] as const;

function PaletteCard({ seed, selected }: { seed: string; selected: boolean }) {
  const hct = Hct.fromInt(argbFromHex(seed));
  const primary = hexFromArgb(Hct.from(hct.hue, 20, 90).toInt()),
    tertiary = hexFromArgb(Hct.from(hct.hue + 50, 20, 85).toInt());
  const container = hexFromArgb(Hct.from(hct.hue, 30, 50).toInt()),
    checkbox = hexFromArgb(Hct.from(hct.hue, 30, 40).toInt());
  return (
    <View
      style={{
        width: 70,
        height: 70,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View
        style={{
          width: 62,
          height: 62,
          borderRadius: 12,
          padding: 10,
          backgroundColor: colors.surface,
        }}
      >
        <View style={{ flex: 1, borderRadius: 21, overflow: 'hidden' }}>
          <View style={{ flex: 1, backgroundColor: primary }} />
          <View style={{ flex: 1, flexDirection: 'row' }}>
            <View style={{ flex: 1, backgroundColor: tertiary }} />
            <View style={{ flex: 1, backgroundColor: container }} />
          </View>
        </View>
      </View>
      {selected ? (
        <View
          style={{
            position: 'absolute',
            width: 25,
            height: 25,
            borderRadius: 12.5,
            backgroundColor: checkbox,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon name="check" size={12} color={colors.surface} />
        </View>
      ) : null}
    </View>
  );
}

export function ThemeSettings() {
  useThemeColors();
  const settings = useSettingsStore(state => state.settings),
    set = useSettingsStore(state => state.set);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  return (
    <>
      <View>
        <SettingsGroup title="外观">
          <SettingsDropdown<AppSettings['themeMode']>
            title="深色模式"
            fallbackLabel="跟随系统"
            icon="darkMode"
            value={settings.themeMode}
            options={[
              { value: 'system', label: '跟随系统' },
              { value: 'light', label: '浅色' },
              { value: 'dark', label: '深色' },
            ]}
            onChange={value => set('themeMode', value)}
          />
          <SettingsItem
            title="配色方案"
            icon="palette"
            detail
            onPress={() => setPaletteOpen(true)}
          />
          {/* TODO(htyf-native): Android wallpaper dynamic colors need a host API. iOS source disables this switch too. */}
          <SettingsSwitchTile
            title="动态配色"
            icon="colorize"
            value={false}
            disabled
            onChange={() => undefined}
          />
          <SettingsSwitchTile
            title="使用系统字体"
            description="关闭后使用 MI Sans 字体"
            icon="font"
            value={settings.useSystemFont}
            onChange={value => set('useSystemFont', value)}
          />
        </SettingsGroup>
        <FlutterText
          variant="bodySmall"
          style={{
            color: colors.textSecondary,
            marginHorizontal: 16,
            marginTop: 8,
          }}
        >
          {Platform.OS === 'android'
            ? '动态配色仅支持安卓12及以上和桌面平台；当前宿主尚未提供动态配色接口'
            : '动态配色仅支持安卓12及以上和桌面平台'}
        </FlutterText>
      </View>
      <SettingsGroup title="显示">
        <SettingsSwitchTile
          title="OLED优化"
          description="深色模式下使用纯黑背景"
          icon="contrast"
          value={settings.oledEnhance}
          onChange={value => set('oledEnhance', value)}
        />
      </SettingsGroup>
      {Platform.OS === 'android' ? (
        <SettingsGroup title="屏幕">
          <SettingsItem
            title="屏幕帧率"
            icon="fps"
            detail
            onPress={() =>
              nav.push('SettingsDetail', { category: 'display-mode' })
            }
          />
        </SettingsGroup>
      ) : null}
      {paletteOpen ? (
        <PageOverlay>
          <TreeDialog
            visible
            title="配色方案"
            inset={40}
            onClose={() => setPaletteOpen(false)}
          >
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                justifyContent: 'center',
                columnGap: 8,
              }}
            >
              {palettes.map(([label, seed]) => (
                <Pressable
                  key={seed}
                  accessibilityRole="button"
                  accessibilityLabel={label}
                  accessibilityState={{
                    selected: settings.themeColor.toLowerCase() === seed,
                  }}
                  onPress={() => {
                    set('themeColor', seed);
                    setPaletteOpen(false);
                  }}
                  style={{ alignItems: 'center', width: 70 }}
                >
                  <PaletteCard
                    seed={seed}
                    selected={settings.themeColor.toLowerCase() === seed}
                  />
                  <FlutterText
                    variant="bodyMedium"
                    numberOfLines={1}
                    style={{
                      color: colors.text,
                      width: 70,
                      textAlign: 'center',
                    }}
                  >
                    {label}
                  </FlutterText>
                </Pressable>
              ))}
            </View>
          </TreeDialog>
        </PageOverlay>
      ) : null}
    </>
  );
}
