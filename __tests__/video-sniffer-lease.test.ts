import { VideoSnifferLeaseGroup } from '@/collector/webview/video-sniffer-lease';
import type { VideoSource } from '@/collector/models/video-source';

it('prevents an older player from cancelling a newer player resolution', async () => {
  const finish: Array<(value: VideoSource) => void> = [];
  const sniffer = {
    resolve: jest.fn(() => new Promise<VideoSource>(resolve => finish.push(resolve))),
    cancel: jest.fn(),
  };
  const group = new VideoSnifferLeaseGroup();
  const oldPlayer = group.lease(sniffer), newPlayer = group.lease(sniffer);
  const first = oldPlayer.resolve('https://site.test/one', {});
  const second = newPlayer.resolve('https://site.test/two', {});
  oldPlayer.cancel();
  expect(sniffer.cancel).not.toHaveBeenCalled();
  finish[0]({ url: 'https://cdn.test/one.mp4', offset: 0, type: 'online' });
  await first;
  oldPlayer.cancel();
  expect(sniffer.cancel).not.toHaveBeenCalled();
  newPlayer.cancel();
  expect(sniffer.cancel).toHaveBeenCalledTimes(1);
  finish[1]({ url: 'https://cdn.test/two.mp4', offset: 0, type: 'online' });
  await second;
});

it('an earlier request from the same player cannot clear the newer request ownership', async () => {
  const finish: Array<(value: VideoSource) => void> = [];
  const sniffer = {
    resolve: jest.fn(() => new Promise<VideoSource>(resolve => finish.push(resolve))),
    cancel: jest.fn(),
  };
  const player = new VideoSnifferLeaseGroup().lease(sniffer);
  const first = player.resolve('one', {}), second = player.resolve('two', {});
  finish[0]({ url: 'one', offset: 0, type: 'online' });
  await first;
  player.cancel();
  expect(sniffer.cancel).toHaveBeenCalledTimes(1);
  finish[1]({ url: 'two', offset: 0, type: 'online' });
  await second;
});
