import React from 'react';
import Renderer from 'react-test-renderer';
import { Dimensions, StyleSheet, Text as MockText } from 'react-native';
import { CollectSyncDialog } from '@/components/CollectSyncDialog';
import { CollectSyncIcon } from '@/components/CollectSyncIcon';
import { SourceRuleDialog } from '@/components/SourceRuleDialog';
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
import {
  SourceDialogHandle,
  sourceDialogRoutes,
} from '@/services/source-dialog-routes';
import * as Motion from 'react-native-reanimated';
let mockReduced = false,
  mockHold = false;
const mockAnimations: { to: number; duration: number; done?: Function }[] = [];
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/image-field-native-mock.cjs'),
  runOnJS: (fn: Function) => fn,
  Easing: { linear: (t: number) => t, bezier: () => (t: number) => t },
  withTiming: jest.fn((to: number, config: any, done?: Function) => {
    mockAnimations.push({ to, duration: config.duration, done });
    if (!mockHold) done?.(true);
    return to;
  }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 59, bottom: 34, left: 2, right: 3 }),
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/services/source-rule-dialog-text', () => ({
  measureRuleDialogText: (
    text: string,
    _w: number,
    _size: number,
    h: number,
  ) => ({ width: text.length * 14 + 0.4, height: h }),
}));
jest.mock('@/services/source-rule-field-text', () => ({
  measureRuleFieldText: () => ({ height: 20.02, baseline: 15 }),
}));
let view: Renderer.ReactTestRenderer | undefined,
  handle: SourceDialogHandle<'WebdavSync' | 'BangumiSync'>,
  id: number;
const get = (testID: string) => view!.root.findAllByProps({ testID })[0];
const style = (testID: string) => StyleSheet.flatten(get(testID).props.style);
const press = async (label: string) =>
  Renderer.act(async () => {
    get(`rule-dialog-button-${label}`).props.onPress();
  });
async function mount(
  plan = { webDav: false, bangumi: false },
  operation?: any,
) {
  handle = new SourceDialogHandle();
  void sourceDialogRoutes.show(() => null, handle);
  id = sourceDialogRoutes.current!.id;
  await Renderer.act(async () => {
    view = Renderer.create(
      <SourceDialogRouteContext.Provider
        value={{
          id,
          progress: { value: 0.5 } as any,
          isCurrent: true,
          reversing: false,
        }}
      >
        <CollectSyncDialog
          plan={plan}
          priority="local"
          onClose={value => handle.dismiss(value)}
          operation={operation}
        />
      </SourceDialogRouteContext.Provider>,
    );
  });
}
beforeEach(() => {
  mockReduced = false;
  mockHold = false;
  mockAnimations.length = 0;
  Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: 1 },
    screen: { width: 402, height: 874, scale: 3, fontScale: 1 },
  });
});
afterEach(async () => {
  await Renderer.act(async () => view?.unmount());
  view = undefined;
  for (const e of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.navigationDisposed(e.id);
  jest.clearAllMocks();
});
it('uses the Source collect AlertDialog overrides, complete-card root fade and measured two-line setup tiles', async () => {
  await mount();
  expect(style('source-rule-dialog-surface')).toMatchObject({
    width: 349,
    borderRadius: 28,
    overflow: 'hidden',
  });
  expect(style('source-rule-dialog-surface').sample()).toEqual({
    opacity: 0.68359375,
  });
  expect(style('source-rule-dialog-icon')).toMatchObject({
    paddingTop: 24,
    paddingBottom: 0,
  });
  expect(style('source-rule-dialog-title-box')).toMatchObject({
    paddingTop: 16,
    paddingHorizontal: 24,
  });
  expect(style('source-rule-dialog-content')).toMatchObject({
    paddingTop: 20,
    paddingBottom: 24,
  });
  expect(style('source-rule-dialog-actions')).toMatchObject({
    paddingTop: 0,
    height: 72,
    paddingBottom: 24,
  });
  expect(
    view!.root
      .findAllByType(MockText)
      .find(n => n.props.children === '开启收藏同步')!.props
      .accessibilityLiveRegion,
  ).toBe('polite');
  await Renderer.act(async () =>
    get('collect-sync-setup-WebdavSync').props.onLayout({
      nativeEvent: { layout: { width: 301 } },
    }),
  );
  const row = get('collect-sync-setup-WebdavSync');
  expect(row.props.style).toMatchObject({ height: 88 });
  let rowSurface = row.parent;
  while (rowSurface && !StyleSheet.flatten(rowSurface.props.style)?.sample) {
    rowSurface = rowSurface.parent;
  }
  expect(StyleSheet.flatten(rowSurface?.props.style)?.sample()).toMatchObject({
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 4,
  });
  const title = get('collect-sync-setup-title');
  expect(StyleSheet.flatten(title.props.style)).toMatchObject({
    left: 56,
    top: 24.990000000000002,
    width: 189,
  });
  expect(style('collect-sync-setup-trailing')).toMatchObject({
    left: 261,
    top: 32,
  });
});
it('vetoes root Back and the mask while a sync step runs, then enables Back after completion', async () => {
  let release!: () => void;
  const gate = new Promise<void>(r => (release = r)),
    operation = jest.fn(() => gate);
  await mount({ webDav: true, bangumi: false }, operation);
  await press('开始同步');
  expect(view!.root.findByType(SourceRuleDialog).props.maskDismiss).toBe(false);
  expect(get('source-rule-dialog-barrier').props.onPress).toBeUndefined();
  await Renderer.act(async () => expect(sourceDialogRoutes.back()).toBe(true));
  expect(handle.isActive).toBe(true);
  expect(operation).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => release());
  expect(view!.root.findByType(SourceRuleDialog).props.title).toBe(
    '收藏已同步',
  );
  await Renderer.act(async () => {
    sourceDialogRoutes.back();
  });
  expect(handle.isActive).toBe(false);
});
it('treats a removed but still mounted root route as inactive before late progress and follow-up steps', async () => {
  let release!: () => void, progress!: Function;
  const gate = new Promise<void>(r => (release = r)),
    operation = jest.fn((_s: any, p: Function) => {
      progress = p;
      return gate;
    });
  await mount({ webDav: true, bangumi: true }, operation);
  await press('开始同步');
  await Renderer.act(async () => handle.dismiss());
  expect(view!.root.findAllByType(CollectSyncDialog)).toHaveLength(1);
  await Renderer.act(async () => {
    progress('late', 1, 1);
    release();
  });
  expect(operation).toHaveBeenCalledTimes(1);
  expect(view!.root.findByType(SourceRuleDialog).props.title).toBe(
    '正在同步收藏',
  );
  expect(
    view!.root
      .findAllByType(MockText)
      .some(n => String(n.props.children).includes('late')),
  ).toBe(false);
});
it('continues on an active covered route and performs all enabled sync steps in Source order', async () => {
  let release!: () => void;
  const gate = new Promise<void>(r => (release = r)),
    operation = jest.fn((step: string) =>
      step === 'webDav' ? gate : Promise.resolve(),
    );
  await mount({ webDav: true, bangumi: true }, operation);
  await press('开始同步');
  void sourceDialogRoutes.show(() => null);
  expect(sourceDialogRoutes.current!.id).not.toBe(id);
  await Renderer.act(async () => release());
  expect(operation.mock.calls.map(c => c[0])).toEqual([
    'webDav',
    'bangumi',
    'upload',
  ]);
  expect(view!.root.findByType(SourceRuleDialog).props.title).toBe(
    '收藏已同步',
  );
});
it('retains outgoing switcher children until their own200ms reverse ends and uses zero duration for disabled animations', async () => {
  mockHold = true;
  await Renderer.act(async () => {
    view = Renderer.create(
      <CollectSyncIcon running={false} finished={false} failed={false} />,
    );
  });
  await Renderer.act(async () =>
    view!.update(<CollectSyncIcon running finished={false} failed={false} />),
  );
  const children = () =>
    view!.root.findAll(
      n =>
        String(n.props?.testID ?? '').startsWith('collect-sync-icon-') &&
        n.props.testID !== 'collect-sync-icon-switcher',
    );
  // Each component and native node share the testID; count their distinct IDs.
  expect(new Set(children().map(n => n.props.testID)).size).toBe(2);
  const outgoing = mockAnimations.find(
    a => a.to === 0 && a.duration === 200 && a.done,
  );
  expect(outgoing).toBeDefined();
  await Renderer.act(async () => outgoing!.done!(true));
  expect(new Set(children().map(n => n.props.testID)).size).toBe(1);
  mockReduced = true;
  mockAnimations.length = 0;
  await Renderer.act(async () =>
    view!.update(<CollectSyncIcon running={false} finished failed={false} />),
  );
  expect(mockAnimations.some(a => a.to === 1 && a.duration === 0)).toBe(true);
  expect(mockAnimations.some(a => a.to === 0 && a.duration === 200)).toBe(true);
});
it('keeps explicit the 48 pt StateAction with 16 × 12 padding and an 8 pt pressed radius', async () => {
  await mount({ webDav: true, bangumi: false });
  const body = () => style('rule-dialog-action-开始同步');
  expect(body()).toMatchObject({
    height: 48,
    paddingLeft: 16,
    paddingRight: 16,
    paddingTop: 12,
    paddingBottom: 12,
  });
  expect(body().sample()).toEqual({ borderRadius: 24 });
  await Renderer.act(async () =>
    get('rule-dialog-button-开始同步').props.onPressIn(),
  );
  expect(body().sample()).toEqual({ borderRadius: 8 });
  expect(
    jest
      .mocked(Motion.withTiming)
      .mock.calls.some(c => c[0] === 8 && c[1]?.duration === 200),
  ).toBe(true);
  await Renderer.act(async () => {
    get('rule-dialog-button-开始同步').props.onTouchCancel();
  });
  expect(body().sample()).toEqual({ borderRadius: 24 });
});
