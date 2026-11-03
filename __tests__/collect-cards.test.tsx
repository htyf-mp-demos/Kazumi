import React from 'react';
import Renderer from 'react-test-renderer';
import {
  Dimensions,
  StyleSheet,
  Text as MockText,
  View as MockView,
} from 'react-native';
import {
  CollectEntryMenu,
  CollectListTile,
  CollectPosterCard,
} from '@/components/CollectLibraryCards';
import { SourceNetworkImage } from '@/components/SourceNetworkImage';
import { MaterialMenu } from '@/components/MaterialMenu';
import { parseBangumiItem, type CollectedBangumi } from '@/types/bangumi';
import { sourceCollectPosterMetrics } from '@/utils/source-collect';
jest.mock('@/components/FlutterText', () => ({ FlutterText: MockText }));
jest.mock('@/components/FlutterLabel', () => ({ FlutterLabel: MockText }));
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
jest.mock('@/components/SourceNetworkImage', () => ({
  SourceNetworkImage: (p: any) => <MockView {...p} />,
}));
jest.mock('@/components/MaterialMenu', () => ({
  MaterialMenu: (p: any) => <MockView testID="menu" {...p} />,
}));
jest.mock('@/components/PageOverlay', () => ({
  PageOverlay: (p: any) => p.children,
}));
let tree: Renderer.ReactTestRenderer;
const entry: CollectedBangumi = {
  bangumi: {
    ...parseBangumiItem({
      id: 42,
      name: 'native',
      name_cn: ' 中文 ',
      date: '2024-02-30',
      rating: { score: 8.5 },
      images: { large: '', common: 'not a fallback' },
    }),
    nameCn: ' 中文 ',
  },
  type: 1,
  updatedAt: 0,
};
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
});
test('Source list has original title, overflow date/year and score, fixed cover geometry and an independent state button', async () => {
  const open = jest.fn(),
    change = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CollectListTile
        entry={entry}
        showRating
        onOpen={open}
        onChangeType={change}
      />,
    );
  });
  expect(tree.root.findByType(SourceNetworkImage).props).toMatchObject({
    uri: '',
    width: 80,
    height: 120,
    borderRadius: 16,
  });
  expect(
    tree.root.findAllByType(MockText).map(n => n.props.children),
  ).toContain(' 中文 ');
  expect(
    tree.root.findAllByType(MockText).map(n => n.props.children),
  ).toContain('2024 年  ·  8.5 分');
  const button = tree.root.findAll(
    n =>
      n.props.accessibilityRole === 'button' &&
      n.props.accessibilityLabel === ' 中文 ，2024 年，8.5 分' &&
      typeof n.props.onPress === 'function',
  )[0];
  await Renderer.act(async () => button.props.onPress());
  expect(open).toHaveBeenCalledTimes(1);
  expect(change).not.toHaveBeenCalled();
  expect(tree.root.findByType(CollectEntryMenu).props.showStatusLabel).toBe(
    true,
  );
});
test('Source poster reserves empty rating rows and uses scale-dependent stacked action geometry', async () => {
  Dimensions.set({
    window: { width: 402, height: 874, scale: 3, fontScale: 2 },
    screen: { width: 402, height: 874, scale: 3, fontScale: 2 },
  });
  const noRating = { ...entry, bangumi: { ...entry.bangumi, ratingScore: 0 } };
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CollectPosterCard
        entry={noRating}
        width={112}
        showRating
        showStatus
        onOpen={jest.fn()}
        onChangeType={jest.fn()}
      />,
    );
  });
  const m = sourceCollectPosterMetrics(112, 2, true, true),
    root = tree.root.findAllByProps({ testID: 'collect-poster-42' }).at(-1)!;
  expect(StyleSheet.flatten(root.props.style)).toMatchObject({
    width: 112,
    height: m.height,
    borderRadius: 16,
  });
  expect(m.stacked).toBe(true);
  expect(tree.root.findByType(SourceNetworkImage).props).toMatchObject({
    width: 112,
    height: 112 / 0.65,
  });
  expect(
    tree.root.findAllByType(MockText).some(n => n.props.children === ''),
  ).toBe(true);
  expect(
    tree.root.findAllByType(MockText).some(n => n.props.children === '在看'),
  ).toBe(true);
  expect(
    tree.root.findByType(CollectEntryMenu).props.showStatusLabel,
  ).toBeUndefined();
});
test('entry menu selects but disables the current type, follows enum order, and isolates cancellation from navigation', async () => {
  const change = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <CollectEntryMenu entry={entry} onChangeType={change} showStatusLabel />,
      {
        createNodeMock: () => ({
          measureInWindow: (cb: Function) => cb(10, 20, 80, 48),
        }),
      },
    );
  });
  for (const n of tree.root.findAll(n =>
    jest.isMockFunction(n.instance?.measureInWindow),
  ))
    n.instance.measureInWindow.mockImplementation((cb: Function) =>
      cb(10, 20, 80, 48),
    );
  await Renderer.act(async () =>
    tree.root
      .findAll(
        n =>
          n.props.accessibilityRole === 'button' &&
          typeof n.props.onPress === 'function',
      )[0]
      .props.onPress(),
  );
  const menu = tree.root.findByType(MaterialMenu);
  expect(menu.props.cornerRadius).toBe(16);
  expect(menu.props.items.map((x: any) => x.label)).toEqual([
    '在看',
    '想看',
    '搁置',
    '看过',
    '抛弃',
    'divider',
    '取消收藏',
  ]);
  expect(menu.props.items[0]).toMatchObject({ selected: true, disabled: true });
  await Renderer.act(async () => menu.props.items.at(-1).onPress());
  expect(change).toHaveBeenCalledWith(0);
  await Renderer.act(async () =>
    tree.update(<CollectEntryMenu entry={entry} showStatusLabel />),
  );
  expect(tree.root.findAllByType(MaterialMenu)).toHaveLength(0);
  expect(
    tree.root.findAll(
      n =>
        n.props.accessibilityRole === 'button' &&
        typeof n.props.onPress === 'function',
    )[0].props.disabled,
  ).toBe(true);
});
