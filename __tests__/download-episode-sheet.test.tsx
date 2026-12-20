import React from 'react';
import Renderer from 'react-test-renderer';
import { DownloadEpisodeSheet } from '@/components/DownloadEpisodeSheet';
import { SourceAdaptiveSheet } from '@/components/SourcePickerSheet';
import { MaterialButton } from '@/components/MaterialUi';
import {
  useDownloadStore,
  type DownloadTask,
} from '@/services/download-manager';
import { parseBangumiItem } from '@/types/bangumi';
jest.mock('@/components/SourceInkRipple', () =>
  require('../test-support/material-button-ink-native-mock.cjs'),
);
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetFlatList: require('react-native').FlatList,
}));
jest.mock('@/components/SourcePickerSheet', () => ({
  SourceAdaptiveSheet: ({ visible, children }: any) =>
    visible ? children : null,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));
const base: DownloadTask = {
  id: '1:r:0',
  bangumi: parseBangumiItem({ id: 1 }),
  pluginName: 'r',
  episodeIndex: 0,
  episodeName: '1',
  url: 'https://cdn.test/file',
  headers: {},
  state: 'complete',
  progress: 1,
  bytes: 100,
  createdAt: 1,
  episodePageUrl: 'page0',
};
afterEach(() => useDownloadStore.setState({ tasks: [] }));
it('selects only eligible episodes, keeps sorted identities and closes before starting the batch', async () => {
  useDownloadStore.setState({
    tasks: [
      base,
      {
        ...base,
        id: '1:r:2',
        episodeIndex: 2,
        state: 'downloading',
        episodePageUrl: 'page2',
      },
    ],
  });
  const order: string[] = [],
    start = jest.fn(() => {
      order.push('start');
    }),
    close = jest.fn(() => {
      order.push('close');
    });
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DownloadEpisodeSheet
        visible
        road={{
          name: 'r',
          data: ['page0', 'page1', 'page2', 'page3'],
          identifier: ['1', '2', '3', '4'],
        }}
        bangumiId={1}
        pluginName="r"
        playingEpisode={0}
        playingRoad={0}
        roadIndex={0}
        onClose={close}
        onStart={start}
      />,
    );
  });
  expect(
    tree.root
      .findAllByType(MaterialButton)
      .find(node => node.props.label === '选择集数')!.props.disabled,
  ).toBe(true);
  await Renderer.act(async () => {
    tree.root
      .findAllByType(MaterialButton)
      .find(node => node.props.label === '全选')!
      .props.onPress();
  });
  const begin = tree.root
    .findAllByType(MaterialButton)
    .find(node => node.props.label === '下载 2 集')!;
  await Renderer.act(async () => {
    begin.props.onPress();
  });
  expect(start).toHaveBeenCalledWith([1, 3]);
  expect(order).toEqual(['close', 'start']);
  await Renderer.act(async () => tree.unmount());
});
it('marks every duplicate page URL as downloaded, including legacy records without episodePageUrl', async () => {
  useDownloadStore.setState({
    tasks: [{ ...base, episodePageUrl: undefined }],
  });
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DownloadEpisodeSheet
        visible
        road={{ name: 'r', data: ['same', 'same'], identifier: ['1', '2'] }}
        bangumiId={1}
        pluginName="r"
        playingEpisode={0}
        playingRoad={0}
        roadIndex={0}
        onClose={jest.fn()}
        onStart={jest.fn()}
      />,
    );
  });
  const all = tree.root
    .findAllByType(MaterialButton)
    .find(node => node.props.label === '全选')!;
  expect(all.props.disabled).toBe(true);
  await Renderer.act(async () => tree.unmount());
});

it('reconciles queued pages while open and consumes the current selection only once', async () => {
  const onStart = jest.fn(),
    onClose = jest.fn();
  const road = {
    name: 'r',
    data: ['page0/?t=1', 'page0?t=2', 'page2'],
    identifier: ['1', '2', '3'],
  };
  let tree!: Renderer.ReactTestRenderer;
  const render = (roadIndex: number) => (
    <DownloadEpisodeSheet
      visible
      road={road}
      roadIndex={roadIndex}
      playingEpisode={0}
      playingRoad={0}
      bangumiId={1}
      pluginName="r"
      onStart={onStart}
      onClose={onClose}
    />
  );
  const press = (label: string) =>
    tree.root.findAllByType(MaterialButton).find(n => n.props.label === label)!
      .props.onPress;
  await Renderer.act(async () => {
    tree = Renderer.create(render(0));
  });
  await Renderer.act(async () => press('全选')());
  const stale = press('下载 3 集');
  await Renderer.act(async () => tree.update(render(1)));
  await Renderer.act(async () => stale());
  expect(onStart).not.toHaveBeenCalled();
  await Renderer.act(async () => press('全选')());
  await Renderer.act(async () => {
    useDownloadStore.setState({
      tasks: [{ ...base, episodePageUrl: 'page0?t=1', state: 'queued' }],
    });
  });
  expect(press('取消全选')).toBeDefined();
  const submit = press('下载 2 集');
  await Renderer.act(async () => {
    useDownloadStore.setState({
      tasks: [
        { ...base, episodePageUrl: 'page0?t=1' },
        { ...base, id: 'new', episodePageUrl: 'page2/' },
      ],
    });
    submit();
    submit();
  });
  expect(onStart).toHaveBeenCalledTimes(1);
  expect(onStart).toHaveBeenCalledWith([1]);
  expect(onClose).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => tree.unmount());
});

it('retires submit as soon as a sheet begins dismissal and ignores duplicate native close', async () => {
  const onClose = jest.fn(),
    onStart = jest.fn();
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <DownloadEpisodeSheet
        visible
        road={{ name: 'r', data: ['page1'], identifier: ['一'] }}
        roadIndex={0}
        playingEpisode={0}
        playingRoad={0}
        bangumiId={1}
        pluginName="r"
        onClose={onClose}
        onStart={onStart}
      />,
    );
  });
  const button = (label: string) =>
    tree.root.findAllByType(MaterialButton).find(n => n.props.label === label)!
      .props.onPress;
  await Renderer.act(async () => button('全选')());
  const submit = button('下载 1 集');
  const sheet = tree.root.findByType(SourceAdaptiveSheet).props;
  await Renderer.act(async () => {
    sheet.onClosing();
    submit();
    sheet.onClose();
  });
  expect(onStart).not.toHaveBeenCalled();
  expect(onClose).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => tree.unmount());
});
