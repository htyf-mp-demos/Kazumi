import React from 'react';
import Renderer from 'react-test-renderer';
import { PlayerSettings } from '@/components/PlayerSettings';
import { SettingsSwitchTile } from '@/components/SettingsControls';
import { SettingsItem } from '@/components/SettingsGroup';
import { Platform } from 'react-native';
import { useSettingsStore } from '@/stores/settings-store';

jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ push: jest.fn() }) }));
jest.mock('@/components/SettingsControls', () => ({
  SettingsSwitchTile: () => null,
  SettingsSliderTile: () => null,
}));
jest.mock('@/components/SettingsGroup', () => ({
  SettingsGroup: ({ children }: { children: React.ReactNode }) => children,
  SettingsItem: () => null,
}));
jest.mock('@/components/SettingsDropdown', () => ({ SettingsDropdown: () => null }));
jest.mock('@/components/MaterialUi', () => ({ MaterialButton: () => null, TreeDialog: () => null }));
jest.mock('@/components/PageOverlay', () => ({ PageOverlay: () => null }));
jest.mock('@/components/FlutterText', () => ({ FlutterText: () => null }));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/services/playback-policy', () => ({
  ...jest.requireActual('@/services/playback-policy'),
  useMeteredNetwork: () => false,
}));

afterEach(() => {
  useSettingsStore.getState().reset();
  jest.restoreAllMocks();
});

it('explains when Android cache changes apply to the current video', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<PlayerSettings />); });
    const setting = tree.root.findAllByType(SettingsItem).find(item => item.props.title === '低内存模式')!;
    expect(setting.props.description).toContain('下次播放');
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});

it('keeps the iOS memory status without the Android-only notice', async () => {
  jest.replaceProperty(Platform, 'OS', 'ios');
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<PlayerSettings />); });
    const setting = tree.root.findAllByType(SettingsItem).find(item => item.props.title === '低内存模式')!;
    expect(setting.props.description).not.toContain('下次播放');
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});

it('offers the download HLS filter setting with an explicit online playback limitation', async () => {
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<PlayerSettings />); });
    const toggle = () => tree.root.findAllByType(SettingsSwitchTile).find(item => item.props.title === '广告过滤')!;
    expect(toggle().props.disabled).not.toBe(true);
    expect(toggle().props.description).toContain('在线播放暂不支持');
    expect(toggle().props.value).toBe(false);
    await Renderer.act(async () => toggle().props.onChange(true));
    expect(useSettingsStore.getState().settings.forceAdBlocker).toBe(true);
    expect(toggle().props.value).toBe(true);
  } finally {
    await Renderer.act(async () => tree?.unmount());
  }
});
