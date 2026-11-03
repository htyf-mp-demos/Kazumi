import React from 'react';
import Renderer from 'react-test-renderer';
import { DownloadEpisodeSheet } from '@/components/DownloadEpisodeSheet';
import { MaterialButton } from '@/components/MaterialUi';
import {
  useDownloadStore,
  type DownloadTask,
} from '@/services/download-manager';
import { parseBangumiItem } from '@/types/bangumi';
jest.mock('@gorhom/bottom-sheet', () => ({
  BottomSheetFlatList: require('react-native').FlatList,
}));
jest.mock('@/components/SourcePickerSheet', () => ({
  sourceSheetSize: (width: number, height: number) => ({
    width,
    height: height * 0.75,
  }),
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
