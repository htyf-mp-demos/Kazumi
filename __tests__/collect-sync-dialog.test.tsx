import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Text as MockText,
  View as MockView,
  Pressable as MockPressable,
} from 'react-native';
import { CollectSyncDialog } from '@/components/CollectSyncDialog';
import {
  CollectSyncStepError,
  type CollectSyncStep,
} from '@/services/source-collect-actions';
jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@/components/SourceRuleDialog', () => ({
  SourceRuleDialog: (p: any) => (
    <MockView testID="dialog" {...p}>
      {p.children}
      {p.actions.map((a: any) => (
        <MockPressable
          key={a.label}
          accessibilityLabel={a.label}
          onPress={a.onPress}
        />
      ))}
    </MockView>
  ),
}));
jest.mock('@/components/CollectSyncIcon', () => ({
  CollectSyncIcon: () => null,
}));
jest.mock('@/components/MaterialUi', () => ({
  TreeDialog: (p: any) => (
    <MockView testID="dialog" {...p}>
      {p.children}
      {p.actions}
    </MockView>
  ),
  MaterialButton: (p: any) => <MockView {...p} accessibilityLabel={p.label} />,
}));
let tree: Renderer.ReactTestRenderer;
const close = jest.fn();
const dialog = () => tree.root.findAllByProps({ testID: 'dialog' }).at(-1)!;
function press(label: string) {
  tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find(n => typeof n.props.onPress === 'function')!
    .props.onPress();
}
const text = () =>
  tree.root
    .findAllByType(MockText)
    .map(n => n.props.children)
    .flat()
    .join('|');
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.clearAllMocks();
});
test('no-services dialog routes directly to each Source service setup', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CollectSyncDialog
        plan={{ webDav: false, bangumi: false }}
        priority="local"
        onClose={close}
      />,
    );
  });
  expect(dialog().props).toMatchObject({
    title: '开启收藏同步',
    variant: 'collectSync',
    contentPaddingTop: 20,
  });
  expect(text()).not.toContain('选择同步服务');
  await Renderer.act(async () => press('WebDAV，设置服务器，开启收藏同步'));
  expect(close).toHaveBeenLastCalledWith('WebdavSync');
  await Renderer.act(async () => press('Bangumi，连接账号，开启状态同步'));
  expect(close).toHaveBeenLastCalledWith('BangumiSync');
});
test('running locks Back/mask/double starts; progress is clamped, later callbacks ignored, and steps stay sequential', async () => {
  let release!: () => void,
    late!: (message: string, current: number, total: number) => void;
  const gate = new Promise<void>(done => (release = done)),
    order: CollectSyncStep[] = [];
  const operation = jest.fn(
    async (step: CollectSyncStep, progress: typeof late) => {
      order.push(step);
      if (step === 'webDav') {
        late = progress;
        progress('已读取', 12, 10);
        await gate;
      }
    },
  );
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CollectSyncDialog
        plan={{ webDav: true, bangumi: true }}
        priority="newest"
        onClose={close}
        operation={operation}
      />,
    );
  });
  const start = tree.root
    .findAllByProps({ accessibilityLabel: '开始同步' })
    .find(n => typeof n.props.onPress === 'function')!.props.onPress;
  await Renderer.act(async () => {
    start();
    start();
  });
  expect(order).toEqual(['webDav']);
  expect(dialog().props.maskDismiss).toBe(false);
  await Renderer.act(async () => dialog().props.onClose());
  expect(close).not.toHaveBeenCalled();
  expect(text()).toContain('已读取 · 12 / 10');
  const bar = tree.root
    .findAllByProps({ accessibilityRole: 'progressbar' })
    .at(-1)!;
  expect(bar.props.accessibilityValue.now).toBe(1);
  await Renderer.act(async () => release());
  expect(order).toEqual(['webDav', 'bangumi', 'upload']);
  expect(dialog().props.title).toBe('收藏已同步');
  await Renderer.act(async () => late('stale', 0, 1));
  expect(text()).not.toContain('stale');
  await Renderer.act(async () => press('完成'));
  expect(close).toHaveBeenCalledTimes(1);
});
test('failed first step still runs Bangumi, skips upload and preserves changes; retry resets steps and enables settings routes', async () => {
  let attempt = 0;
  const operation = jest.fn(async (step: CollectSyncStep) => {
    if (step === 'webDav' && attempt++ === 0)
      throw new CollectSyncStepError('服务器离线');
  });
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CollectSyncDialog
        plan={{ webDav: true, bangumi: true }}
        priority="remote"
        onClose={close}
        operation={operation}
      />,
    );
  });
  await Renderer.act(async () => press('开始同步'));
  expect(operation.mock.calls.map(x => x[0])).toEqual(['webDav', 'bangumi']);
  expect(dialog().props.title).toBe('部分同步完成');
  expect(text()).toContain('已完成的更改已保留');
  expect(text()).toContain('服务器离线');
  expect(text()).toContain('前两步未全部完成');
  await Renderer.act(async () => press('检查设置'));
  expect(close).toHaveBeenLastCalledWith('WebdavSync');
  await Renderer.act(async () => press('重新同步'));
  expect(operation.mock.calls.map(x => x[0])).toEqual([
    'webDav',
    'bangumi',
    'webDav',
    'bangumi',
    'upload',
  ]);
  expect(dialog().props.title).toBe('收藏已同步');
  expect(text()).not.toContain('服务器离线');
});
test('unexpected failures use Source interrupted text; disposal prevents follow-up steps and progress updates', async () => {
  const failed = jest.fn(async () => {
    throw Error('private detail');
  });
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CollectSyncDialog
        plan={{ webDav: false, bangumi: true }}
        priority="local"
        onClose={close}
        operation={failed}
      />,
    );
  });
  await Renderer.act(async () => press('开始同步'));
  expect(dialog().props.title).toBe('同步未完成');
  expect(text()).toContain('连接中断，请检查网络或设置');
  expect(text()).not.toContain('private detail');
  await Renderer.act(async () => tree.unmount());
  let release!: () => void,
    progress!: (message: string, current: number, total: number) => void;
  const gate = new Promise<void>(done => (release = done)),
    job = jest.fn(async (_step: CollectSyncStep, cb: typeof progress) => {
      progress = cb;
      await gate;
    });
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CollectSyncDialog
        plan={{ webDav: true, bangumi: true }}
        priority="local"
        onClose={close}
        operation={job}
      />,
    );
  });
  await Renderer.act(async () => press('开始同步'));
  await Renderer.act(async () => tree.unmount());
  await Renderer.act(async () => {
    progress('late', 1, 1);
    release();
  });
  expect(job).toHaveBeenCalledTimes(1);
});
