import React from 'react';
import Renderer from 'react-test-renderer';
import * as FS from '@dr.pogodin/react-native-fs';
import { DownloadScreen } from '@/screens/DownloadScreen';
import { DownloadRecordCard } from '@/components/DownloadRecordCard';
import { PageOverlayHost } from '@/components/PageOverlay';
import { MaterialButton } from '@/components/MaterialUi';
import {
  useDownloadStore,
  type DownloadTask,
} from '@/services/download-manager';
import * as manager from '@/services/download-manager';
import { parseBangumiItem } from '@/types/bangumi';
import { groupDownloads } from '@/utils/downloads';
jest.mock('@/components/SourceInkRipple', () =>
  require('../test-support/material-button-ink-native-mock.cjs'),
);
const mockNav = {
  navigate: jest.fn(),
  addListener: jest.fn(() => () => {}),
  goBack: jest.fn(),
};
jest.mock('@react-navigation/native', () => ({ useNavigation: () => mockNav }));
jest.mock('@dr.pogodin/react-native-fs', () => ({
  DocumentDirectoryPath: '/docs',
  exists: jest.fn(async () => true),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
jest.mock('@/components/SourceNetworkImage', () => ({
  SourceNetworkImage: () => null,
}));
jest.mock('@/components/ScreenHeader', () => ({ ScreenHeader: () => null }));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
const task: DownloadTask = {
  id: '42:rule:3',
  bangumi: parseBangumiItem({ id: 42, name: 'test' }),
  pluginName: 'rule',
  episodeIndex: 3,
  episodeName: '第4集',
  url: 'https://cdn.test/4.mp4',
  headers: {},
  state: 'paused',
  progress: 0.3,
  bytes: 1024,
  createdAt: 1,
};
function press(tree: Renderer.ReactTestRenderer, label: string) {
  const node = tree.root
    .findAllByProps({ accessibilityLabel: label })
    .find(value => typeof value.props.onPress === 'function');
  if (!node) throw Error(`Missing ${label}`);
  node.props.onPress();
}
async function mount() {
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <>
        <DownloadScreen />
        <PageOverlayHost />
      </>,
    );
  });
  return tree;
}
afterEach(() => {
  jest.restoreAllMocks();
  useDownloadStore.setState({ tasks: [] });
  mockNav.navigate.mockClear();
});

it('retains initial expansion through completion snapshots and later manual collapse', async () => {
  useDownloadStore.setState({ tasks: [task] });
  const tree = await mount();
  expect(tree.root.findByType(DownloadRecordCard).props.expanded).toBe(true);
  await Renderer.act(async () => {
    useDownloadStore.setState({
      tasks: [
        {
          ...task,
          state: 'complete',
          progress: 1,
          localUri: 'file:///docs/video.mp4',
        },
      ],
    });
  });
  expect(tree.root.findByType(DownloadRecordCard).props.expanded).toBe(true);
  await Renderer.act(async () => press(tree, '收起剧集'));
  await Renderer.act(async () => {
    useDownloadStore.setState({
      tasks: [{ ...task, state: 'complete', progress: 1, bytes: 2048 }],
    });
  });
  expect(tree.root.findByType(DownloadRecordCard).props.expanded).toBe(false);
  await Renderer.act(async () => tree.unmount());
});

it('does not delete files before the explicit confirmation and supports cancel', async () => {
  const remove = jest.spyOn(manager, 'deleteDownload').mockResolvedValue();
  useDownloadStore.setState({ tasks: [task] });
  const tree = await mount();
  await Renderer.act(async () => press(tree, '删除'));
  expect(remove).not.toHaveBeenCalled();
  const cancel = tree.root
    .findAllByType(MaterialButton)
    .find(node => node.props.label === '取消')!;
  await Renderer.act(async () => cancel.props.onPress());
  expect(remove).not.toHaveBeenCalled();
  await Renderer.act(async () => press(tree, '删除'));
  const confirm = tree.root
    .findAllByType(MaterialButton)
    .find(node => node.props.label === '删除')!;
  await Renderer.act(async () => confirm.props.onPress());
  expect(remove).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledWith(task.id);
  await Renderer.act(async () => tree.unmount());
});

it('checks the real file before offline navigation and preserves non-contiguous episode identity', async () => {
  useDownloadStore.setState({
    tasks: [
      { ...task, state: 'complete', localUri: 'file:///docs/4.mp4' },
      {
        ...task,
        id: '42:rule:0',
        episodeIndex: 0,
        state: 'complete',
        localUri: 'file:///docs/1.mp4',
      },
    ],
  });
  const tree = await mount();
  await Renderer.act(async () => press(tree, '展开剧集'));
  const plays = tree.root
    .findAllByProps({ accessibilityLabel: '播放' })
    .filter(node => typeof node.props.onPress === 'function');
  await Renderer.act(async () => plays[plays.length - 1].props.onPress());
  expect(FS.exists).toHaveBeenCalledWith('/docs/4.mp4');
  expect(mockNav.navigate).toHaveBeenCalledWith(
    'Player',
    expect.objectContaining({
      episodeIndex: 1,
      offlineEpisodeIndex: 3,
      offlineEpisodeIndices: [0, 3],
    }),
  );
  jest.mocked(FS.exists).mockResolvedValueOnce(false);
  mockNav.navigate.mockClear();
  await Renderer.act(async () => plays[plays.length - 1].props.onPress());
  expect(mockNav.navigate).not.toHaveBeenCalled();
  await Renderer.act(async () => tree.unmount());
});

it('groups by subject and rule, retains record insertion order and sorts logical episode numbers', () => {
  const result = groupDownloads([
    { ...task, episodeIndex: 3, createdAt: 3 },
    { ...task, id: 'other:0', pluginName: 'other', createdAt: 2 },
    { ...task, id: '42:rule:0', episodeIndex: 0, createdAt: 1 },
  ]);
  expect(result.map(record => record.pluginName)).toEqual(['rule', 'other']);
  expect(result[0].episodes.map(row => row.episodeIndex)).toEqual([0, 3]);
});
