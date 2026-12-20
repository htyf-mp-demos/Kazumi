jest.mock('react-native-reanimated', () =>
  require('../test-support/catalog-action139-native-mock.cjs'),
);
import { SourceResolverConsole } from '@/utils/source-player-details';
import { SourcePlayerDebug } from '@/services/source-player-debug';
import { sourceSheetSize } from '@/components/SourcePickerSheet';
jest.mock('@gorhom/bottom-sheet', () => ({}));
test('resolver is last100 FIFO, each attempt clears and hides, stale/disposed tasks cannot write', () => {
  const consoleModel = new SourceResolverConsole(),
    first = consoleModel.begin(),
    observer = jest.fn();
  consoleModel.subscribe(observer);
  for (let i = 0; i < 103; i++) first(`log ${i}`);
  expect(consoleModel.getSnapshot().lines).toHaveLength(100);
  expect(consoleModel.getSnapshot().lines[0]).toBe('log 3');
  consoleModel.toggle();
  const second = consoleModel.begin();
  expect(consoleModel.getSnapshot()).toEqual({ visible: false, lines: [] });
  first('stale');
  second('current');
  expect(consoleModel.getSnapshot().lines).toEqual(['current']);
  consoleModel.dispose();
  second('late');
  consoleModel.toggle();
  expect(consoleModel.getSnapshot()).toEqual({
    visible: false,
    lines: ['current'],
  });
});
test('player logs remain unbounded within a playback and reset on player replacement', () => {
  const debug = new SourcePlayerDebug();
  expect(debug.getSnapshot()).toMatchObject({
    width: 0,
    height: 0,
    videoParams: '',
    audioParams: '',
    playlist: '',
    videoBitrate: '',
    audioBitrate: '',
    audioTracks: '',
    videoTracks: '',
    logs: [],
  });
  for (let i = 0; i < 501; i++) debug.appendNativeLog(`raw ${i}`);
  expect(debug.getSnapshot().logs.length).toBe(501);
  expect(debug.getSnapshot().logs[0]).toBe('raw 0');
  debug.beginPlayback('next');
  expect(debug.getSnapshot()).toMatchObject({ url: 'next', logs: [] });
  debug.appendNativeLog('new player');
  debug.dispose();
  debug.appendNativeLog('late');
  expect(debug.getSnapshot().logs).toEqual(['new player']);
});
test('Source detail sheet is .86 portrait/tablet and .95 only compact landscape; existing defaults preserved', () => {
  expect(sourceSheetSize(393, 852, 0.86, 0.95)).toEqual({
    width: 393,
    height: 852 * 0.86,
  });
  expect(sourceSheetSize(852, 393, 0.86, 0.95)).toEqual({
    width: 852 * 0.72,
    height: 393 * 0.95,
  });
  expect(sourceSheetSize(1200, 800, 0.86, 0.95)).toEqual({
    width: 640,
    height: 800 * 0.86,
  });
  expect(sourceSheetSize(852, 393)).toEqual({
    width: 852 * 0.72,
    height: 393 * 0.9,
  });
});
