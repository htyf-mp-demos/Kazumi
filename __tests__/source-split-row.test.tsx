import Renderer from 'react-test-renderer';
import { View } from 'react-native';
import {
  useSourceSplitRow,
  useSourceSplitRowColor,
} from '@/hooks/useSourceSplitRow';
import { materialPalette } from '@/theme/colors';
import { sourceRgba } from '@/utils/source-implicit-decoration';

jest.mock('react-native-reanimated', () =>
  require('../test-support/image-field-native-mock.cjs'),
);
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

it('uses the source row state precedence and blends selected content with the container', async () => {
  const palette = materialPalette('#4caf50', false);
  let surface!: () => Record<string, unknown>;
  let color!: () => readonly number[];
  function Row(state: Parameters<typeof useSourceSplitRow>[0]) {
    const row = useSourceSplitRow({ topRadius: 16, ...state });
    const label = useSourceSplitRowColor(palette.danger, row.selection);
    surface = (row.surface as unknown as { sample: typeof surface }).sample;
    color = () => label.value;
    return <View />;
  }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<Row />);
  });
  expect(surface()).toMatchObject({
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 4,
  });
  expect(color()).toEqual(sourceRgba(palette.danger));

  await Renderer.act(async () => tree.update(<Row hovered />));
  expect(surface()).toMatchObject({
    borderTopLeftRadius: 12,
    borderBottomLeftRadius: 12,
  });
  await Renderer.act(async () => tree.update(<Row hovered focused />));
  expect(surface()).toMatchObject({
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
  });
  await Renderer.act(async () => tree.update(<Row enabled={false} pressed />));
  expect(surface()).toMatchObject({
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 4,
  });

  await Renderer.act(async () => tree.update(<Row selected />));
  expect(surface()).toMatchObject({
    borderTopLeftRadius: 16,
    borderBottomLeftRadius: 16,
    backgroundColor: palette.secondaryContainer + 'ff',
  });
  expect(color()).toEqual(sourceRgba(palette.onSecondaryContainer));
  await Renderer.act(async () => tree.unmount());
});

jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/FlutterText', () => ({ FlutterText: () => null }));

it('settings items restore asymmetric group corners after hover and press', async () => {
  const { SettingsItem } = require('@/components/SettingsGroup');
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SettingsItem
        title="播放"
        onPress={jest.fn()}
        edgeStyle={{ borderTopLeftRadius: 16 }}
      />,
    );
  });
  try {
    const row = () =>
      tree.root
        .findAllByProps({ accessibilityLabel: '播放' })
        .find(node => typeof node.props.onPressIn === 'function')!;
    const shape = () =>
      tree.root.findAllByType(View)[0].props.style[1].sample();
    expect(shape()).toMatchObject({
      borderTopLeftRadius: 16,
      borderBottomLeftRadius: 4,
    });
    await Renderer.act(async () => row().props.onHoverIn());
    expect(shape()).toMatchObject({
      borderTopLeftRadius: 12,
      borderBottomLeftRadius: 12,
    });
    await Renderer.act(async () => row().props.onPressIn());
    expect(shape()).toMatchObject({
      borderTopLeftRadius: 16,
      borderBottomLeftRadius: 16,
    });
    await Renderer.act(async () => {
      row().props.onPressOut();
      row().props.onHoverOut();
    });
    expect(shape()).toMatchObject({
      borderTopLeftRadius: 16,
      borderBottomLeftRadius: 4,
    });
  } finally {
    await Renderer.act(async () => tree.unmount());
  }
});
