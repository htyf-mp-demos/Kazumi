jest.mock('@/components/SourceImageFieldPaint', () => ({
  ImageFieldBorderPaint: () => null,
}));
jest.mock('@/components/SourceInkRipple', () => ({
  useSourceInkRipple: () => ({
    begin: jest.fn(),
    cancel: jest.fn(),
    confirm: jest.fn(),
    resize: jest.fn(),
    layer: null,
  }),
}));
import React from 'react';
import Renderer from 'react-test-renderer';
import {
  SourceSyncplayHomeSheet,
  SourceSyncplayRoomSheet,
  SourceSyncplayServerSheet,
  SourceSyncplayRoomNumberCard,
  showSourceSyncplaySheet,
} from '@/components/SourceSyncplaySheet';
import { SourceSyncplayUiController } from '@/services/source-syncplay-ui-controller';
import { SourceOutlinedField } from '@/components/SourceOutlinedField';
import { SourceSyncplayTile } from '@/components/SourceSyncplayTile';
import { SourceRouteBottomSheet } from '@/components/SourceRouteBottomSheet';
import { SourceSyncplayButton } from '@/components/SourceSyncplayButton';
import { FlutterText } from '@/components/FlutterText';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useSettingsStore } from '@/stores/settings-store';
import jssdk from '@htyf-mp/js-sdk';
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: jest.fn(() => 1),
  ReduceMotion: { Never: 'never' },
  runOnUI: (f: Function) => f,
  Easing: { linear: (t: number) => t, bezier: () => (t: number) => t },
}));
jest.mock('@gorhom/bottom-sheet', () => ({ BottomSheetModal: () => null }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('react-native-gesture-handler', () => ({
  ScrollView: require('react-native').ScrollView,
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: (options: unknown) => options,
}));

let tree: Renderer.ReactTestRenderer;
const buttons = (label: string) =>
  tree.root.findAll(
    n =>
      n.props.accessibilityLabel === label &&
      typeof n.props.onPress === 'function',
  );
const action = (label: string) =>
  tree.root
    .findAllByType(SourceSyncplayButton)
    .find(n => n.props.action.label === label)!.props.action;
const field = (label: string) =>
  tree.root
    .findAllByType(SourceOutlinedField)
    .find(n => n.props.labelText === label)!;
const press = async (label: string) =>
  Renderer.act(async () => buttons(label)[0].props.onPress());
async function render(node: React.ReactNode, strict = false) {
  await Renderer.act(async () => {
    tree = Renderer.create(
      strict ? <React.StrictMode>{node}</React.StrictMode> : <>{node}</>,
    );
  });
}
beforeEach(() => {
  jest.useFakeTimers();
  useSettingsStore.getState().reset();
  jssdk.setClipboardString = jest.fn(async () => {});
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 400, height: 800, scale: 1, fontScale: 1 });
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  for (const e of sourceDialogRoutes.getSnapshot())
    sourceDialogRoutes.nativeDismissed(e.id);
  jest.useRealTimers();
  jest.restoreAllMocks();
});
test('real home exposes three original destinations and adaptive .8/.95 root sheet', async () => {
  const close = jest.fn();
  await render(
    <SourceSyncplayHomeSheet
      controller={new SourceSyncplayUiController()}
      onClose={close}
    />,
  );
  expect(tree.root.findByType(SourceRouteBottomSheet).props).toMatchObject({
    heightFactor: 0.8,
    compactLandscapeHeightFactor: 0.95,
    expanded: false,
  });
  await press('创建房间');
  await press('加入房间');
  await press('同步服务器');
  expect(close.mock.calls).toEqual([['create'], ['join'], ['server']]);
  expect(tree.root.findAllByType(SourceOutlinedField)).toHaveLength(0);
});
test('join validates both fields, filters non-ASCII digits and saves before dismiss/connection exactly once', async () => {
  const c = new SourceSyncplayUiController(),
    events: string[] = [],
    create = jest
      .spyOn(c, 'createRoom')
      .mockImplementation(async (room, name) => {
        events.push(`connect:${room}:${name}`);
      }),
    close = jest.fn(() => {
      events.push(
        `close:${useSettingsStore.getState().settings.syncPlayUserName}`,
      );
    });
  await render(
    <SourceSyncplayRoomSheet isCreate={false} controller={c} onClose={close} />,
  );
  await Renderer.act(async () => action('加入房间').onPress());
  expect(field('房间号').props.errorText).toBe('请输入房间号');
  expect(create).not.toHaveBeenCalled();
  await Renderer.act(async () => {
    field('房间号').props.onChange('00a1234６');
    field('昵称').props.onChange(' aBcd ');
  });
  expect(field('房间号').props.value).toBe('001234');
  const stale = field('昵称').props.onSubmit;
  await Renderer.act(async () => stale());
  await Renderer.act(async () => stale());
  expect(events).toEqual(['close:aBcd', 'connect:001234:aBcd']);
  expect(close).toHaveBeenCalledTimes(1);
});
test('join never consumes lazy create-room randomness; saved username remains exact until submission', async () => {
  useSettingsStore.getState().set('syncPlayUserName', ' saved ');
  const random = jest.spyOn(Math, 'random');
  await render(
    <SourceSyncplayRoomSheet
      isCreate={false}
      controller={new SourceSyncplayUiController()}
      onClose={() => {}}
    />,
  );
  expect(field('昵称').props.value).toBe(' saved ');
  expect(random).not.toHaveBeenCalled();
});
test('create generates eight digits, refresh changes displayed and copied value, submits generated room', async () => {
  useSettingsStore.getState().set('syncPlayUserName', 'Name');
  const random = jest.spyOn(Math, 'random').mockReturnValue(0),
    c = new SourceSyncplayUiController(),
    create = jest.spyOn(c, 'createRoom').mockResolvedValue();
  await render(
    <SourceSyncplayRoomSheet isCreate controller={c} onClose={() => {}} />,
  );
  expect(tree.root.findByType(SourceSyncplayRoomNumberCard).props.room).toBe(
    '00000000',
  );
  random.mockReturnValue(0.9);
  await press('重新生成');
  await press('复制');
  expect(jssdk.setClipboardString).toHaveBeenLastCalledWith('99999999');
  await Renderer.act(async () => action('创建并加入').onPress());
  expect(create).toHaveBeenLastCalledWith('99999999', 'Name');
});
test('copy responds immediately to pending clipboard; retained earlier timeout clears a later copy after room changes', async () => {
  jest
    .spyOn(jssdk, 'setClipboardString')
    .mockReturnValue(new Promise(() => {}));
  await render(<SourceSyncplayRoomNumberCard room="12345678" label="房间号" />);
  await press('复制');
  expect(buttons('已复制')).toHaveLength(1);
  await Renderer.act(async () => {
    jest.advanceTimersByTime(1000);
    tree.update(
      <SourceSyncplayRoomNumberCard room="22222222" label="房间号" />,
    );
  });
  expect(buttons('复制')).toHaveLength(1);
  await press('复制');
  await Renderer.act(async () => jest.advanceTimersByTime(1000));
  expect(buttons('复制')).toHaveLength(1);
});
test('strict effect replay creates a fresh copy owner; disposed callbacks cannot update it', async () => {
  await render(
    <SourceSyncplayRoomNumberCard room="12345678" label="房间号" />,
    true,
  );
  await press('复制');
  expect(jssdk.setClipboardString).toHaveBeenCalledWith('12345678');
  expect(buttons('已复制')).toHaveLength(1);
  await Renderer.act(async () => jest.advanceTimersByTime(2000));
  expect(buttons('复制')).toHaveLength(1);
});
test('server official order, selected state and custom raw value are Source-defined; invalid address cannot save', async () => {
  const close = jest.fn();
  await render(<SourceSyncplayServerSheet onClose={close} />);
  expect(
    tree.root.findAllByType(SourceSyncplayTile).map(n => n.props.title),
  ).toEqual([
    'syncplay.pl:8995',
    'syncplay.pl:8996',
    'syncplay.pl:8997',
    'syncplay.pl:8998',
    'syncplay.pl:8999',
    '自定义服务器',
  ]);
  expect(
    tree.root
      .findAllByType(SourceSyncplayTile)
      .filter(n => n.props.selected)
      .map(n => n.props.title),
  ).toEqual(['syncplay.pl:8996']);
  await press('自定义服务器');
  await Renderer.act(async () => action('保存').onPress());
  expect(field('服务器地址').props.errorText).toBe('地址格式为 host:port');
  expect(close).not.toHaveBeenCalled();
  await Renderer.act(async () =>
    field('服务器地址').props.onChange('  SYNCPLAY.PL:0x2324  '),
  );
  expect(field('服务器地址').props.errorText).toBe(null);
  await Renderer.act(async () => action('保存').onPress());
  expect(useSettingsStore.getState().settings.syncPlayEndPoint).toBe(
    'SYNCPLAY.PL:0x2324',
  );
  expect(close).toHaveBeenCalledTimes(1);
});
test('custom endpoint default does not silently canonicalize to official selection; removed-field callbacks cannot alter saved choice', async () => {
  useSettingsStore.getState().set('syncPlayEndPoint', 'SYNCPLAY.PL:8996');
  await render(<SourceSyncplayServerSheet onClose={() => {}} />);
  const old = field('服务器地址').props.onChange;
  expect(
    tree.root.findAllByType(SourceSyncplayTile).find(n => n.props.selected)
      ?.props.title,
  ).toBe('自定义服务器');
  await press('syncplay.pl:8998');
  await Renderer.act(async () => old('evil:123'));
  await Renderer.act(async () => action('保存').onPress());
  expect(useSettingsStore.getState().settings.syncPlayEndPoint).toBe(
    'syncplay.pl:8998',
  );
});
test('compact landscape puts primary in header, suppresses nickname helper and preserves cancel-free compact footer', async () => {
  jest
    .spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 800, height: 400, scale: 1, fontScale: 1 });
  await render(
    <SourceSyncplayRoomSheet
      isCreate={false}
      controller={new SourceSyncplayUiController()}
      onClose={() => {}}
    />,
  );
  expect(field('昵称').props.helperText).toBe(null);
  expect(
    tree.root
      .findAllByType(SourceSyncplayButton)
      .map(n => n.props.action.label),
  ).toEqual(['加入房间']);
});
test('unmounted submit cannot persist settings or start new attempt', async () => {
  const c = new SourceSyncplayUiController(),
    create = jest.spyOn(c, 'createRoom').mockResolvedValue();
  await render(
    <SourceSyncplayRoomSheet isCreate controller={c} onClose={() => {}} />,
  );
  const old = action('创建并加入').onPress;
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => old());
  expect(create).not.toHaveBeenCalled();
  expect(useSettingsStore.getState().settings.syncPlayUserName).toBe('');
});
test('actual root pop resolves before reverse completes and creates only one active destination; departed page skips it', async () => {
  const c = new SourceSyncplayUiController();
  let current = true;
  const pending = showSourceSyncplaySheet(c, () => current);
  let first = sourceDialogRoutes.getSnapshot().at(-1)!;
  expect(first.animationStyle).toMatchObject({
    forwardMs: 250,
    reverseMs: 200,
  });
  sourceDialogRoutes.complete(first.id, first.revision);
  (
    first.content as React.ReactElement<{ onClose: (value: string) => void }>
  ).props.onClose('join');
  for (let i = 0; i < 4; i++) await Promise.resolve();
  const entries = sourceDialogRoutes.getSnapshot();
  expect(entries).toHaveLength(2);
  expect(entries.filter(e => e.phase !== 'reverse')).toHaveLength(1);
  expect(entries.find(e => e.id === first.id)?.phase).toBe('reverse');
  const second = sourceDialogRoutes.current!;
  expect(second.id).not.toBe(first.id);
  sourceDialogRoutes.nativeDismissed(first.id);
  sourceDialogRoutes.nativeDismissed(second.id);
  await pending;
  const skipped = showSourceSyncplaySheet(c, () => current);
  first = sourceDialogRoutes.getSnapshot()[0];
  (
    first.content as React.ReactElement<{ onClose: (value: string) => void }>
  ).props.onClose('create');
  current = false;
  await skipped;
  sourceDialogRoutes.nativeDismissed(first.id);
  expect(sourceDialogRoutes.getSnapshot()).toHaveLength(0);
});

test('connecting and connected home are driven by a real controller boundary; cancel/leave clears immediately', async () => {
  let resolve!: (v: any) => void;
  const conn = {
    disconnect: jest.fn(async () => {}),
    sendChatMessage: jest.fn(async () => {}),
  };
  const c = new SourceSyncplayUiController(
    () =>
      new Promise(r => {
        resolve = r;
      }),
  );
  const pending = c.createRoom('12345678', 'Name');
  await Promise.resolve();
  await render(<SourceSyncplayHomeSheet controller={c} onClose={() => {}} />);
  expect(action('取消连接')).toBeDefined();
  expect(buttons('创建房间')).toHaveLength(0);
  await Renderer.act(async () => {
    resolve(conn);
    await pending;
  });
  expect(tree.root.findByType(SourceSyncplayRoomNumberCard).props.room).toBe(
    '12345678',
  );
  await Renderer.act(async () => action('断开连接').onPress());
  expect(buttons('创建房间')).toHaveLength(1);
  expect(conn.disconnect).toHaveBeenCalledTimes(1);
});
test('compact keyboard description follows docked keyboard metrics, while floating keyboard keeps description', async () => {
  const rn = require('react-native');
  jest
    .spyOn(rn, 'useWindowDimensions')
    .mockReturnValue({ width: 800, height: 400, scale: 1, fontScale: 1 });
  jest
    .spyOn(rn.Keyboard, 'metrics')
    .mockReturnValue({ screenY: 250, screenX: 0, width: 800, height: 150 });
  await render(
    <SourceSyncplayRoomSheet
      isCreate
      controller={new SourceSyncplayUiController()}
      onClose={() => {}}
    />,
  );
  const hasDescription = () =>
    tree.root
      .findAllByType(FlutterText)
      .some(n => n.props.children === '将房间号分享给好友');
  expect(hasDescription()).toBe(false);
  await Renderer.act(async () => tree.unmount());
  jest
    .spyOn(rn.Keyboard, 'metrics')
    .mockReturnValue({ screenY: 250, screenX: 0, width: 300, height: 150 });
  await render(
    <SourceSyncplayRoomSheet
      isCreate
      controller={new SourceSyncplayUiController()}
      onClose={() => {}}
    />,
  );
  expect(hasDescription()).toBe(true);
});

test('room number scales the full paragraph including spacing instead of resizing only its font', async () => {
  await render(<SourceSyncplayRoomNumberCard room="12345678" label="房间号" />);
  const hidden = tree.root
    .findAllByType(FlutterText)
    .find(n => n.props.accessible === false)!;
  await Renderer.act(async () =>
    hidden.props.onTextLayout({
      nativeEvent: { lines: [{ width: 200, height: 32 }] },
    }),
  );
  const box = tree.root.findAll(
    n =>
      typeof n.props.onLayout === 'function' && n.props.style?.marginTop === 2,
  )[0];
  await Renderer.act(async () =>
    box.props.onLayout({ nativeEvent: { layout: { width: 100 } } }),
  );
  const scale = tree.root.findAll(
    n => n.props.style?.transformOrigin && n.props.style?.transform,
  )[0];
  expect(scale.props.style.transform).toEqual([{ scale: 0.5 }]);
  const visible = tree.root
    .findAllByType(FlutterText)
    .find(
      n => n.props.variant === 'headlineSmall' && n.props.accessible !== false,
    )!;
  expect(visible.props.style.letterSpacing).toBe(4);
  expect(visible.props.adjustsFontSizeToFit).toBeUndefined();
});
