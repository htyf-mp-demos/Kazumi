import { createDrpyPageResolver } from '@/collector/script/drpy-page-resolver';
import { VideoSnifferLeaseGroup } from '@/collector/webview/video-sniffer-lease';
import type { VideoSniffer } from '@/collector/webview/video-sniffer-types';

it('passes the playback offset and the rule page cookie and agent to the existing sniffer', async () => {
  const sniffer: VideoSniffer = { resolve: jest.fn(async () => ({url:'https://fixture.test/video.m3u8',offset:7,type:'online' as const})), cancel:jest.fn() };
  const adapter = createDrpyPageResolver(sniffer);
  const result = await adapter('https://fixture.test/watch', {headers:{cookie:'session=1','user-agent':'rule agent',Referer:'https://fixture.test/'},offset:7});
  expect(sniffer.resolve).toHaveBeenCalledWith('https://fixture.test/watch', {offset:7,pageSession:{cookie:'session=1',userAgent:'rule agent'}});
  expect(result.url).toBe('https://fixture.test/video.m3u8');
});

it('cancels the scoped sniffer when the request is aborted', async () => {
  let reject!: (error:Error) => void;
  const sniffer: VideoSniffer = {resolve:jest.fn(() => new Promise((_r,j) => { reject = j; })), cancel:jest.fn(() => reject(Error('cancelled')))};
  const control = new AbortController(), adapter = createDrpyPageResolver(sniffer);
  const pending = adapter('https://fixture.test/watch',{headers:{},offset:0,signal:control.signal});
  pending.catch(() => {});
  control.abort(Error('cancelled'));
  await expect(pending).rejects.toThrow('cancelled');
  expect(sniffer.cancel).toHaveBeenCalledTimes(1);
});

it('does not cancel a later owner of the shared native sniffer', async () => {
  const underlying: VideoSniffer = {resolve:jest.fn(() => new Promise(() => {})), cancel:jest.fn()};
  const group = new VideoSnifferLeaseGroup(), first = group.lease(underlying), second = group.lease(underlying);
  const control = new AbortController(), adapter = createDrpyPageResolver(first);
  const pending = adapter('https://fixture.test/first',{headers:{},offset:0,signal:control.signal});
  pending.catch(() => {});
  void second.resolve('https://fixture.test/second',{});
  control.abort();
  expect(underlying.cancel).not.toHaveBeenCalled();
});

it('does not cancel the sniffer after its request has completed', async () => {
  const sniffer: VideoSniffer = { resolve:jest.fn(async () => ({url:'https://fixture.test/video.mp4',offset:0,type:'online' as const})), cancel:jest.fn() };
  const control = new AbortController();
  await createDrpyPageResolver(sniffer)('https://fixture.test/watch',{headers:{},offset:0,signal:control.signal});
  control.abort();
  expect(sniffer.cancel).not.toHaveBeenCalled();
});

it('does not start a page request if already cancelled', async () => {
  const sniffer: VideoSniffer = { resolve:jest.fn(), cancel:jest.fn() };
  const control = new AbortController();
  control.abort(Error('already cancelled'));
  await expect(createDrpyPageResolver(sniffer)('https://fixture.test/watch',{headers:{},offset:0,signal:control.signal})).rejects.toThrow('already cancelled');
  expect(sniffer.resolve).not.toHaveBeenCalled();
  expect(sniffer.cancel).not.toHaveBeenCalled();
});
