import React from 'react';
import Renderer from 'react-test-renderer';
import { Platform } from 'react-native';
import { useSourceInkRipple } from '@/components/SourceInkRipple';
jest.mock('react-native-reanimated', () =>
  require('../test-support/catalog-action139-native-mock.cjs'),
);
jest.mock('@shopify/react-native-skia', () =>
  require('../test-support/ink-sparkle140-skia-mock.cjs'),
);
jest.mock('react-native-svg', () => ({
  __esModule: true,
  default: 'MockSvg',
  Circle: 'MockCircle',
}));
jest.mock('@/hooks/useReducedMotion', () => ({
  useReducedMotion: () => false,
}));
const frames = require('../test-support/catalog-action139-native-mock.cjs');
const descriptor = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
let ink: ReturnType<typeof useSourceInkRipple>,
  tree: Renderer.ReactTestRenderer;
function Harness() {
  ink = useSourceInkRipple();
  return ink.layer;
}
afterEach(() => {
  Renderer.act(() => tree?.unmount());
  Object.defineProperty(Platform, 'OS', descriptor);
});
test.each([
  ['ios', 102],
  ['ios', 64],
  ['android', 102],
  ['android', 64],
])(
  'default ListTile ink uses Source theme splash alpha on %s (%i)',
  async (platform, alpha) => {
    Object.defineProperty(Platform, 'OS', {
      configurable: true,
      value: platform,
    });
    await Renderer.act(async () => {
      tree = Renderer.create(<Harness />);
    });
    await Renderer.act(async () => {
      ink.begin([20, 20], [350, 64], '#c8c8c8', alpha as number);
      await Promise.resolve();
    });
    Renderer.act(() => {
      frames.__tick(0);
      frames.__tick(100);
    });
    if (platform === 'ios') {
      const circle = tree.root.findAll(
        n => typeof n.props.animatedProps?.sampleProps === 'function',
      )[0];
      expect(circle.props.animatedProps.sampleProps().opacity).toBe(
        (alpha as number) / 255,
      );
    } else {
      const shader = tree.root
        .findAllByProps({ testID: 'sparkle-shader' })
        .find(n => typeof n.type === 'string')!;
      expect(shader.props.uniforms.value.u_color[3]).toBe(
        (alpha as number) / 255,
      );
    }
  },
);
