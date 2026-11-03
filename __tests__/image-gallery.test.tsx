import React from 'react';
import Renderer from 'react-test-renderer';
import { FlatList } from 'react-native';
import { ImagePreviewScreen } from '@/screens/ImagePreviewScreen';
import { RichText } from '@/components/RichText';
import { bbcodeImages, parseBBCode } from '@/utils/bbcode';
import { photoCanPanHorizontally } from '@/utils/photo-view';

const mockParams = {
  imageUrls: Array.from(
    { length: 200 },
    (_, index) => `https://example.test/${index}.png`,
  ),
  initialIndex: 80,
};
jest.mock('@react-navigation/native', () => ({
  useNavigation: () => ({ goBack: jest.fn() }),
  useRoute: () => ({ params: mockParams }),
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, bottom: 34, left: 0, right: 0 }),
}));
jest.mock('@/components/FlutterText', () => ({
  FlutterText: require('react-native').Text,
}));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/StateIconBadge', () => ({
  StateIconBadge: () => null,
}));
jest.mock('@/components/ScreenHeader', () => ({
  getCapsuleHeaderLayout: () => ({ collisionRightEdge: 350 }),
}));
jest.mock('@/components/FlutterLoadingIndicator', () => ({
  FlutterLoadingIndicator: () => null,
}));
jest.mock('@/components/CachedImage', () => ({
  CachedImage: require('react-native').Image,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: () => true }));

it('opens the clicked duplicate occurrence with every valid image in document order', async () => {
  const text =
      '[img]https://example.test/a.png[/img][b][img]https://example.test/b.png[/img][/b][img]https://example.test/a.png[/img][img]javascript:bad[/img]',
    images = bbcodeImages(parseBBCode(text)),
    open = jest.fn();
  expect(images.map(image => image.uri)).toEqual([
    'https://example.test/a.png',
    'https://example.test/b.png',
    'https://example.test/a.png',
  ]);
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<RichText text={text} onImage={open} />);
  });
  const buttons = tree.root
    .findAllByProps({ accessibilityLabel: '查看图片' })
    .filter(node => typeof node.props.onPress === 'function');
  // Composite Text and its native node share the callback; use the final occurrence.
  await Renderer.act(async () => buttons.at(-1)!.props.onPress());
  expect(open).toHaveBeenCalledWith(
    images.map(image => image.uri),
    2,
  );
  await Renderer.act(async () => tree.unmount());
});
it('opens a late gallery index without mounting every remote image', async () => {
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<ImagePreviewScreen />);
  });
  const list = tree.root.findByType(FlatList);
  expect(list.props.initialScrollIndex).toBe(80);
  const mounted = tree.root.findAll(node =>
    node.props.source?.uri?.startsWith('https://example.test/'),
  );
  expect(mounted.length).toBeGreaterThan(0);
  expect(mounted.length).toBeLessThan(20);
  expect(mounted.some(node => node.props.source.uri.endsWith('/80.png'))).toBe(
    true,
  );
  expect(mounted.some(node => node.props.source.uri.endsWith('/199.png'))).toBe(
    false,
  );
  await Renderer.act(async () => tree.unmount());
});
it('lets the gallery own outward edge drags while a zoomed image owns inward movement', () => {
  const view = { width: 400, height: 800 },
    image = { width: 400, height: 400 };
  expect(
    photoCanPanHorizontally({ scale: 1, x: 0, y: 0 }, 10, view, image),
  ).toBe(false);
  expect(
    photoCanPanHorizontally({ scale: 2, x: 0, y: 0 }, 10, view, image),
  ).toBe(true);
  expect(
    photoCanPanHorizontally({ scale: 2, x: 200, y: 0 }, 10, view, image),
  ).toBe(false);
  expect(
    photoCanPanHorizontally({ scale: 2, x: 200, y: 0 }, -10, view, image),
  ).toBe(true);
  expect(
    photoCanPanHorizontally({ scale: 2, x: -200, y: 0 }, -10, view, image),
  ).toBe(false);
});
