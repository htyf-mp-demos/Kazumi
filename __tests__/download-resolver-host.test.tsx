import React from 'react';
import Renderer from 'react-test-renderer';
import { DownloadResolverHost } from '@/collector/DownloadResolverHost';
import {
  configureDownloadResolver,
  pauseDownload,
  type DownloadTask,
} from '@/services/download-manager';
import { usePluginStore } from '@/stores/plugin-store';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import { parseBangumiItem } from '@/types/bangumi';
import type { VideoSource } from '@/collector/models/video-source';
import { currentDownloadRule } from '@/services/download-rule-policy';
const mockSniffers: Array<{
  resolve: jest.Mock;
  cancel: jest.Mock;
  finish?: (source: VideoSource) => void;
}> = [];
jest.mock('@/services/download-manager', () => ({
  configureDownloadResolver: jest.fn(),
  pauseDownload: jest.fn(),
}));
jest.mock('@/collector/engine/rule-engine', () => ({
  createRuleEngine: (sniffer: any) => ({
    resolveVideo: (_rule: unknown, url: string) => sniffer.resolve(url, {}),
  }),
}));
jest.mock('@/collector/webview', () => ({
  VideoSnifferHost: require('react').forwardRef((_props: unknown, ref: any) => {
    const host = require('react').useMemo(() => {
      const next = {
        resolve: jest.fn(),
        cancel: jest.fn(),
        finish: undefined as ((mockSource: any) => void) | undefined,
      };
      next.resolve.mockImplementation(
        () =>
          new Promise(resolve => {
            next.finish = resolve;
          }),
      );
      mockSniffers.push(next);
      return next;
    }, []);
    require('react').useImperativeHandle(ref, () => host, []);
    return null;
  }),
}));
const task: DownloadTask = {
  id: '1:r:0',
  bangumi: parseBangumiItem({ id: 1 }),
  pluginName: 'r',
  episodeIndex: 0,
  episodeName: '1',
  episodePageUrl: 'page1',
  url: '',
  headers: {},
  state: 'resolving',
  progress: 0,
  bytes: 0,
  createdAt: 1,
};
afterEach(() => {
  mockSniffers.length = 0;
  jest.clearAllMocks();
  usePluginStore.setState({ installedRules: [] });
});
it('isolates concurrent sniffs and settles cancelled/unmounted leases even when the underlying WebView never rejects', async () => {
  usePluginStore.setState({
    installedRules: [
      { ...createEmptyPluginRule(), name: 'r', useWebview: true },
    ],
  });
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<DownloadResolverHost />);
  });
  expect(currentDownloadRule('r')).toMatchObject({
    configured: true, rule: { adBlocker: false },
  });
  const resolve = jest.mocked(configureDownloadResolver).mock.calls[0][0]!;
  const firstAbort = new AbortController(),
    secondAbort = new AbortController();
  const first = resolve(task, firstAbort.signal).then(
    () => '',
    error => (error as Error).message,
  );
  const second = resolve(
    { ...task, id: '1:r:1', episodePageUrl: 'page2' },
    secondAbort.signal,
  );
  expect(mockSniffers[0].resolve).toHaveBeenCalledWith('page1', {});
  expect(mockSniffers[1].resolve).toHaveBeenCalledWith('page2', {});
  firstAbort.abort();
  expect(await first).toBe('已暂停');
  expect(mockSniffers[1].cancel).not.toHaveBeenCalled();
  mockSniffers[1].finish!({
    url: 'https://cdn.test/2.mp4',
    offset: 0,
    type: 'online',
  });
  await expect(second).resolves.toMatchObject({
    url: 'https://cdn.test/2.mp4',
  });
  const third = resolve(
    { ...task, id: '1:r:2', episodePageUrl: 'page3' },
    new AbortController().signal,
  ).then(
    () => '',
    error => (error as Error).message,
  );
  await Renderer.act(async () => tree.unmount());
  expect(currentDownloadRule('r').configured).toBe(false);
  expect(await third).toBe('已暂停');
  expect(pauseDownload).toHaveBeenCalledWith('1:r:0');
  expect(pauseDownload).toHaveBeenCalledWith('1:r:2');
  expect(
    jest.mocked(configureDownloadResolver).mock.calls.at(-1)?.[0],
  ).toBeUndefined();
});
