import React from 'react';
import Renderer from 'react-test-renderer';
import { TextInput, Text as MockText, View as MockView } from 'react-native';
import { getRandomBytesAsync } from 'expo-crypto';
import { DanmakuShieldEditor } from '@/components/DanmakuShieldEditor';
import { removeSourceToast, useSourceToast } from '@/services/source-toast';
import { useSettingsStore } from '@/stores/settings-store';
import { storage } from '@/services/storage';
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
}));
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/SourceState', () => ({
  SourceState: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => <MockView>{p.children}</MockView>,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
let tree: Renderer.ReactTestRenderer;
const input = () => tree.root.findByType(TextInput);
beforeEach(async () => {
  jest.clearAllMocks();
  removeSourceToast();
  useSettingsStore.getState().reset();
  storage.remove('kazumi-shield-changes');
  await Renderer.act(async () => {
    tree = Renderer.create(<DanmakuShieldEditor />);
  });
});
afterEach(async () => {
  await Renderer.act(async () => tree.unmount());
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
});
test('late completion does not erase a newer draft; single deletion writes the Source tombstone', async () => {
  let release!: (bytes: Uint8Array) => void;
  const gate = new Promise<Uint8Array>(done => (release = done));
  jest.mocked(getRandomBytesAsync).mockReturnValueOnce(gate);
  await Renderer.act(async () =>
    input().props.onChangeText('\u0085first\u0085'),
  );
  let pending!: Promise<void>;
  await Renderer.act(async () => {
    pending = input().props.onSubmitEditing();
  });
  expect(getRandomBytesAsync).toHaveBeenCalledWith(16);
  await Renderer.act(async () => input().props.onChangeText('second'));
  await Renderer.act(async () => {
    release(new Uint8Array(16));
    await pending;
  });
  expect(input().props.value).toBe('second');
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual(['first']);
  const remove = tree.root
    .findAllByProps({ accessibilityLabel: '删除规则 first' })
    .find(n => typeof n.props.onPress === 'function')!;
  await Renderer.act(async () => remove.props.onPress());
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual([]);
  expect(
    JSON.parse(useSettingsStore.getState().settings.danmakuShieldSyncState)
      .entries,
  ).toEqual([expect.objectContaining({ rule: 'first', deleted: true })]);
});
test('duplicates retain input and report Source result; native save failure retains draft and exposes retry feedback', async () => {
  await Renderer.act(async () => input().props.onChangeText('first'));
  await Renderer.act(async () => input().props.onSubmitEditing());
  expect(input().props.value).toBe('');
  await Renderer.act(async () => input().props.onChangeText('first'));
  await Renderer.act(async () => input().props.onSubmitEditing());
  expect(input().props.value).toBe('first');
  expect(useSourceToast.getState().current?.message).toBe('已存在该关键词');
  await Renderer.act(async () => {
    useSettingsStore.getState().reset();
    input().props.onChangeText('retry-draft');
  });
  jest
    .mocked(getRandomBytesAsync)
    .mockRejectedValueOnce(Error('Crypto unavailable'));
  await Renderer.act(async () => input().props.onSubmitEditing());
  expect(input().props.value).toBe('retry-draft');
  expect(useSourceToast.getState().current?.message).toBe(
    '屏蔽规则保存失败，请重试',
  );
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual([]);
});
test('Dart trim/UTF16 length guards run before persistence', async () => {
  await Renderer.act(async () => input().props.onChangeText('😀'.repeat(33)));
  await Renderer.act(async () => input().props.onSubmitEditing());
  expect(useSourceToast.getState().current?.message).toBe('关键词过长');
  expect(getRandomBytesAsync).not.toHaveBeenCalled();
  await Renderer.act(async () => input().props.onChangeText('\u0085  '));
  await Renderer.act(async () => input().props.onSubmitEditing());
  expect(getRandomBytesAsync).not.toHaveBeenCalled();
  expect(useSettingsStore.getState().settings.danmakuShield).toEqual([]);
});

test('repeated identical validation feedback replaces the root request each time', async () => {
  await Renderer.act(async () => input().props.onChangeText('😀'.repeat(33)));
  await Renderer.act(async () => input().props.onSubmitEditing());
  const first = useSourceToast.getState().current!;
  await Renderer.act(async () => input().props.onSubmitEditing());
  const second = useSourceToast.getState().current!;
  expect(second.message).toBe('关键词过长');
  expect(second.revision).toBe(first.revision + 1);
  removeSourceToast(first.revision);
  expect(useSourceToast.getState().current).toBe(second);
});

test('Source controller save failure still posts after editor unmount', async () => {
  let reject!: (error: Error) => void;
  jest
    .mocked(getRandomBytesAsync)
    .mockReturnValueOnce(new Promise((_resolve, fail) => (reject = fail)));
  await Renderer.act(async () => input().props.onChangeText('late failure'));
  let pending!: Promise<void>;
  await Renderer.act(async () => {
    pending = input().props.onSubmitEditing();
  });
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => {
    reject(Error('owned native crypto failure'));
    await pending;
  });
  expect(useSourceToast.getState().current?.message).toBe(
    '屏蔽规则保存失败，请重试',
  );
});
