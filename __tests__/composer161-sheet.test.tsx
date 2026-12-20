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
import { DanmakuDestinationSheet } from '@/components/DanmakuDestinationSheet';
import { DanmakuSourceRow } from '@/components/DanmakuSourceRow';
import { SourceIconButton } from '@/components/SourceIconButton';
import { SourceDialogRouteContext } from '@/components/SourceDialogRouteContext';
jest.mock('@/components/SourceIconButton', () =>
  require('../test-support/search175-icon-session-boundary.cjs'),
);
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
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
});
test('destination uses exact original copy and leading glyphs with no invented trailing chevrons', async () => {
  const close = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(<DanmakuDestinationSheet onClose={close} />);
  });
  const rows = tree.root.findAllByType(DanmakuSourceRow);
  expect(
    rows.map(n => ({
      title: n.props.title,
      subtitle: n.props.subtitle,
      leading: n.props.leading,
      trailing: n.props.trailing,
    })),
  ).toEqual([
    {
      title: '一起看聊天室',
      subtitle: '与同房间的朋友聊天',
      leading: 'groups',
      trailing: false,
    },
    {
      title: '视频弹幕',
      subtitle: '发送至远程弹幕库',
      leading: 'subtitlesOutlined',
      trailing: false,
    },
  ]);
  const dismiss = tree.root.findByType(SourceIconButton);
  expect(dismiss.props).toMatchObject({ label: '关闭', icon: 'close' });
  await Renderer.act(async () => dismiss.props.onPress());
  expect(close).toHaveBeenLastCalledWith();
  await Renderer.act(async () => rows[0].props.onPress());
  expect(close).toHaveBeenLastCalledWith('chatRoom');
  await Renderer.act(async () => rows[1].props.onPress());
  expect(close).toHaveBeenLastCalledWith('remoteDanmaku');
});

test('a queued destination choice expires when another route covers its sheet', async () => {
  const close = jest.fn();
  type Route = NonNullable<React.ContextType<typeof SourceDialogRouteContext>>;
  const progress = { value: 1 } as Route['progress'];
  const render = (isCurrent: boolean) => (
    <SourceDialogRouteContext.Provider value={{ id: 99, progress, isCurrent, reversing: false }}>
      <DanmakuDestinationSheet onClose={close} />
    </SourceDialogRouteContext.Provider>
  );
  await Renderer.act(async () => { tree = Renderer.create(render(true)); });
  const old = tree.root.findAllByType(DanmakuSourceRow)[1].props.onPress;
  await Renderer.act(async () => tree.update(render(false)));
  await Renderer.act(async () => old());
  await Renderer.act(async () => tree.update(render(true)));
  await Renderer.act(async () => old());
  expect(close).not.toHaveBeenCalled();
  await Renderer.act(async () => tree.root.findAllByType(DanmakuSourceRow)[1].props.onPress());
  expect(close).toHaveBeenCalledWith('remoteDanmaku');
});
