import React from 'react';
import Renderer from 'react-test-renderer';
import { CollectorProvider, useCollector } from '@/collector/CollectorProvider';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
import type { VideoSource } from '@/collector/models/video-source';

const mockFinish: Array<(result: VideoSource) => void> = [];
const mockSniffer = {
  resolve: jest.fn(() => new Promise<VideoSource>(resolve => mockFinish.push(resolve))),
  cancel: jest.fn(),
};
jest.mock('@/theme/colors', () => ({ useThemeColors: () => ({}) }));
jest.mock('@/collector/DownloadResolverHost', () => ({ DownloadResolverHost: () => null }));
jest.mock('@/collector/captcha/SourceCaptchaWebViewHost', () => ({ SourceCaptchaWebViewHost: () => null }));
jest.mock('@/collector/webview', () => ({
  VideoSnifferHost: require('react').forwardRef((_props: unknown, ref: any) => {
    require('react').useImperativeHandle(ref, () => mockSniffer, []);
    return null;
  }),
}));

it('assigns separate ownership to engines created for different player routes', async () => {
  let create!: ReturnType<typeof useCollector>['getRuleEngine'];
  function Probe() { create = useCollector().getRuleEngine; return null; }
  let tree!: Renderer.ReactTestRenderer;
  try {
    await Renderer.act(async () => { tree = Renderer.create(<CollectorProvider><Probe /></CollectorProvider>); });
    const oldPlayer = create(), newPlayer = create();
    const rule = { ...createEmptyPluginRule(), baseURL: 'https://site.test/' };
    const old = oldPlayer.resolveVideo(rule, 'https://site.test/one');
    const next = newPlayer.resolveVideo(rule, 'https://site.test/two');
    oldPlayer.cancelResolve();
    expect(mockSniffer.cancel).not.toHaveBeenCalled();
    mockFinish[0]({ url: 'https://cdn.test/one.mp4', offset: 0, type: 'online' });
    await old;
    newPlayer.cancelResolve();
    expect(mockSniffer.cancel).toHaveBeenCalledTimes(1);
    mockFinish[1]({ url: 'https://cdn.test/two.mp4', offset: 0, type: 'online' });
    await next;
  } finally {
    await Renderer.act(async () => tree?.unmount());
    mockFinish.length = 0;
    jest.clearAllMocks();
  }
});
