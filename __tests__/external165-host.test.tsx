import React from 'react';
import Renderer from 'react-test-renderer';
import Video from 'react-native-video';
import { SourceExternalVideoHost } from '@/components/SourceExternalVideoHost';
import { SourceExternalVideoOwner } from '@/services/source-external-video';
const mockPresent = jest.fn(async () => {}),
  mockDismiss = jest.fn(async () => {});
jest.mock('react-native-video', () => ({
  __esModule: true,
  default: require('react').forwardRef((_p: unknown, ref: unknown) => {
    require('react').useImperativeHandle(ref, () => ({
      presentFullscreenPlayer: mockPresent,
      dismissFullscreenPlayer: mockDismiss,
    }));
    return null;
  }),
}));
let tree: Renderer.ReactTestRenderer, owner: SourceExternalVideoOwner;
const native = () => tree.root.findByType(Video).props;
async function begin(strict = false) {
  let opened!: Promise<void>;
  await Renderer.act(async () => {
    tree = Renderer.create(
      strict ? (
        <React.StrictMode>
          <SourceExternalVideoHost owner={owner} />
        </React.StrictMode>
      ) : (
        <SourceExternalVideoHost owner={owner} />
      ),
    );
  });
  await Renderer.act(async () => {
    opened = owner.open('https://media.test/a.m3u8', 'https://origin.test/');
  });
  return { opened };
}
beforeEach(() => {
  owner = new SourceExternalVideoOwner();
  jest.clearAllMocks();
  mockPresent.mockResolvedValue();
  mockDismiss.mockResolvedValue();
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
});
test('independent actual native consumer carries only Referer,starts from original default speed and plays after DidPresent', async () => {
  const { opened } = await begin();
  expect(native()).toMatchObject({
    source: {
      uri: 'https://media.test/a.m3u8',
      headers: { Referer: 'https://origin.test/' },
    },
    resizeMode: 'contain',
    paused: true,
    rate: 1,
    volume: 1,
    muted: false,
    controls: false,
    showNotificationControls: true,
  });
  expect(native().source.startPosition).toBeUndefined();
  expect(mockPresent).not.toHaveBeenCalled();
  await Renderer.act(async () => native().onLoad());
  expect(mockPresent).toHaveBeenCalledTimes(1);
  expect(native().paused).toBe(true);
  await Renderer.act(async () => native().onFullscreenPlayerWillPresent());
  await opened;
  await Renderer.act(async () => native().onFullscreenPlayerDidPresent());
  expect(native().paused).toBe(false);
  await Renderer.act(async () => native().onFullscreenPlayerDidDismiss());
  expect(owner.getSnapshot()).toBe(null);
});
test('duplicate loads do not present multiple controllers; delayed callbacks after Done cannot revive playback', async () => {
  const { opened } = await begin();
  const callbacks = native();
  await Renderer.act(async () => {
    callbacks.onLoad();
    callbacks.onLoad();
  });
  expect(mockPresent).toHaveBeenCalledTimes(1);
  await Renderer.act(async () => callbacks.onFullscreenPlayerWillPresent());
  await opened;
  await Renderer.act(async () => {
    callbacks.onFullscreenPlayerWillDismiss();
    callbacks.onFullscreenPlayerDidPresent();
  });
  expect(native().paused).toBe(true);
  await Renderer.act(async () => callbacks.onFullscreenPlayerDidDismiss());
  await Renderer.act(async () => callbacks.onLoad());
  expect(mockPresent).toHaveBeenCalledTimes(1);
});
test('actual native command rejection fails pending request instead of calling it presented', async () => {
  mockPresent.mockRejectedValueOnce(new Error('native unavailable'));
  const { opened } = await begin(),
    result = opened.catch(e => e.message);
  await Renderer.act(async () => native().onLoad());
  expect(await result).toBe('Error: native unavailable');
  expect(owner.getSnapshot()).toBe(null);
});
test('pre-load native error fails attempt; after-presentation decode error retains stock AVKit until Done', async () => {
  let { opened } = await begin();
  let result = opened.catch(e => e.message);
  await Renderer.act(async () =>
    native().onError({ error: { localizedDescription: 'HTTP403' } }),
  );
  expect(await result).toBe('HTTP403');
  await Renderer.act(async () => {
    opened = owner.open('https://media.test/two', 'ref');
  });
  await Renderer.act(async () => native().onLoad());
  await Renderer.act(async () => native().onFullscreenPlayerWillPresent());
  await opened;
  await Renderer.act(async () =>
    native().onError({ error: { errorString: 'decode' } }),
  );
  expect(owner.getSnapshot()).not.toBe(null);
  await Renderer.act(async () => native().onFullscreenPlayerDidDismiss());
});
test('strict host/effect replay keeps current media owner alive and real root disposal rejects pending load', async () => {
  const { opened } = await begin(true),
    result = opened.catch(e => e.message);
  expect(owner.getSnapshot()).not.toBe(null);
  await Renderer.act(async () => tree.unmount());
  expect(await result).toBe('External video host disposed');
});
