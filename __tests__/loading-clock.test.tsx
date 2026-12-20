import Renderer from 'react-test-renderer';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { LOADING_CLOCK_MS } from '@/components/loading-shape';

const mockElapsed = { value: 0 };
let mockReduced = false;
const mockTiming = jest.fn((_to: number, _config: unknown) => mockElapsed.value);
const mockCancel = jest.fn();

jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => mockReduced,
}));
jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (component: unknown) => component },
    useSharedValue: () => mockElapsed,
    useAnimatedProps: () => ({}),
    useAnimatedStyle: () => ({}),
    cancelAnimation: (value: unknown) => mockCancel(value),
    withTiming: (to: number, config: unknown) => mockTiming(to, config),
    withRepeat: (value: number) => value,
    withSequence: (first: number) => first,
    Easing: { linear: (t: number) => t },
  };
});
jest.mock('react-native-svg', () => {
  const { View } = require('react-native');
  return { __esModule: true, default: View, Path: View };
});

it('freezes the elapsed sample for reduced motion and resumes from it', async () => {
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<FlutterLoadingIndicator />);
  });
  expect(mockTiming.mock.calls[0]).toEqual([
    LOADING_CLOCK_MS, expect.objectContaining({ duration: LOADING_CLOCK_MS }),
  ]);

  mockElapsed.value = 871;
  mockReduced = true;
  mockTiming.mockClear();
  await Renderer.act(async () => tree.update(<FlutterLoadingIndicator />));
  expect(mockTiming).not.toHaveBeenCalled();
  expect(mockCancel).toHaveBeenCalledWith(mockElapsed);
  expect(mockElapsed.value).toBe(871);

  mockReduced = false;
  await Renderer.act(async () => tree.update(<FlutterLoadingIndicator />));
  expect(mockTiming.mock.calls[0]).toEqual([
    LOADING_CLOCK_MS, expect.objectContaining({ duration: LOADING_CLOCK_MS - 871 }),
  ]);
  await Renderer.act(async () => tree.unmount());
});
