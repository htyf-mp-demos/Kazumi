import React from 'react';
import Renderer from 'react-test-renderer';
import { PanResponder, View } from 'react-native';
import { SelectedTrackType, SelectedVideoTrackType } from 'react-native-video';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { SourceVideoPageLayout } from '@/components/SourceVideoPageLayout';
import { VideoPlayer } from '@/components/VideoPlayer';
import { PlayerVideoControls } from '@/components/PlayerVideoControls';
import { useSettingsStore } from '@/stores/settings-store';
import { removeSourceToast } from '@/services/source-toast';

// Exercise the installed react-native-video JS wrapper. Only its native view
// is replaced: this does not establish actual iOS/Android playback behavior.
// Jest defaults to the package's lib entry; Metro selects its react-native src.
jest.mock('react-native-video', () => jest.requireActual('react-native-video/src'));
jest.mock('react-native-video/src/specs/VideoNativeComponent', () => ({
  __esModule: true,
  default: 'RNCVideoFixture',
}));
jest.mock('@/components/PlayerVideoControls', () => ({
  PlayerVideoControls: () => null,
  PlayerIconButton: () => null,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/MaterialUi', () => ({ MaterialSnackBar: () => null }));
jest.mock('@/components/PageOverlay', () => ({ PageOverlay: () => null }));
jest.mock('@/components/CapsuleRow', () => ({ CapsuleRow: () => null }));
jest.mock('react-native-gesture-handler', () => ({
  ScrollView: require('react-native').ScrollView,
  GestureDetector: (p: { children: React.ReactNode }) => p.children,
  usePanGesture: (config: unknown) => config,
}));
jest.mock('@gorhom/bottom-sheet', () => ({}));
jest.mock('react-native-reanimated', () => ({
  ...require('../test-support/catalog-action139-native-mock.cjs'),
  withSpring: () => 1,
  ReduceMotion: { Never: 'never' },
  runOnUI: (fn: Function) => fn,
}));

const uri = 'https://fixture.test/video.m3u8';
const headers = { 'user-agent': 'FixtureAgent', referer: 'https://fixture.test/' };
const audioTrack = { type: SelectedTrackType.SYSTEM };
const textTrack = { type: SelectedTrackType.SYSTEM };
const videoTrack = { type: SelectedVideoTrackType.AUTO };
function Harness() {
  const [fullscreen, setFullscreen] = React.useState(false);
  return (
    <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
      <SourceVideoPageLayout fullscreen={fullscreen} disableAnimations tabs={<View />}
        renderPlayer={layout => <VideoPlayer uri={uri} headers={headers} playbackSession={7}
          fullscreen={fullscreen} fillsWindow={layout.fillsWindow}
          audioTrack={audioTrack} textTrack={textTrack} videoTrack={videoTrack}
          onFullscreen={() => setFullscreen(value => !value)} />}
      />
    </SafeAreaInsetsContext.Provider>
  );
}
let tree: Renderer.ReactTestRenderer;
beforeEach(() => {
  jest.useFakeTimers();
  useSettingsStore.getState().reset();
  jest.spyOn(require('react-native'), 'useWindowDimensions')
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  jest.spyOn(PanResponder, 'create')
    .mockImplementation(config => ({ panHandlers: config as never }));
});
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  useSettingsStore.getState().reset();
  removeSourceToast();
  jest.restoreAllMocks();
  jest.useRealTimers();
});
test('installed RN Video wrapper keeps the native source and tracks stable on fullscreen and rotation', async () => {
  await Renderer.act(async () => { tree = Renderer.create(<Harness />); });
  const native = () => tree.root.findByType('RNCVideoFixture' as any);
  const before = native();
  await Renderer.act(async () => before.props.onVideoLoad({ nativeEvent: { duration: 120 } }));
  await Renderer.act(async () => before.props.onVideoProgress({ nativeEvent: {
    currentTime: 42.5, playableDuration: 90, seekableDuration: 120,
  } }));
  await Renderer.act(async () => tree.root.findByType(PlayerVideoControls).props.onPlayPause());
  const paused = native().props.paused;
  const source = native().props.src;
  const audio = before.props.selectedAudioTrack, text = before.props.selectedTextTrack,
    video = before.props.selectedVideoTrack;
  expect(source.uri).toBe(uri);
  expect(source.requestHeaders).toEqual(expect.arrayContaining([
    { key: 'user-agent', value: 'FixtureAgent' },
    { key: 'referer', value: 'https://fixture.test/' },
  ]));
  await Renderer.act(async () => tree.root.findByType(PlayerVideoControls).props.onFullscreen());
  expect(native()).toBe(before);
  expect(native().props.src).toBe(source);
  expect(native().props.selectedAudioTrack).toBe(audio);
  expect(native().props.selectedTextTrack).toBe(text);
  expect(native().props.selectedVideoTrack).toBe(video);
  expect(native().props.paused).toBe(paused);
  await Renderer.act(async () => {
    jest.mocked(require('react-native').useWindowDimensions)
      .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
    tree.update(<Harness />);
  });
  expect(native()).toBe(before);
  expect(native().props.src).toBe(source);
  expect(native().props.selectedAudioTrack).toBe(audio);
  expect(native().props.selectedTextTrack).toBe(text);
  expect(native().props.selectedVideoTrack).toBe(video);
  expect(native().props.paused).toBe(paused);
  await Renderer.act(async () => tree.root.findByType(PlayerVideoControls).props.onFullscreen());
  expect(native()).toBe(before);
  expect(native().props.src).toBe(source);
  expect(native().props.paused).toBe(paused);
});

test('changing a selected audio index reaches RN Video without changing its media source', async () => {
  let select!: (index: number) => void;
  function SelectionHarness() {
    const [index, setIndex] = React.useState(0);
    select = setIndex;
    const track = React.useMemo(() => ({ type: SelectedTrackType.INDEX, value: index }), [index]);
    return <SafeAreaInsetsContext.Provider value={{ top: 0, bottom: 0, left: 0, right: 0 }}>
      <VideoPlayer uri={uri} headers={headers} playbackSession={7} audioTrack={track} />
    </SafeAreaInsetsContext.Provider>;
  }
  await Renderer.act(async () => { tree = Renderer.create(<SelectionHarness />); });
  const native = () => tree.root.findByType('RNCVideoFixture' as any);
  const source = native().props.src;
  expect(native().props.selectedAudioTrack).toEqual({ type: 'index', value: '0' });
  await Renderer.act(async () => select(1));
  expect(native().props.selectedAudioTrack).toEqual({ type: 'index', value: '1' });
  expect(native().props.src).toBe(source);
});
