import React, { useCallback } from 'react';
import Renderer from 'react-test-renderer';
import { ScrollView, View } from 'react-native';
import {
  SourceSheetPager,
  useSheetPageFocus,
} from '@/components/SourceSheetPager';
jest.mock('@/components/FlutterLabel', () => ({
  FlutterLabel: require('react-native').Text,
}));
jest.mock('@/hooks/useReducedMotion', () => ({ useReducedMotion: jest.fn(() => true) }));
it('gives only the visible focused page a vertical scroll registration, including image-preview cover/return', async () => {
  const registered = new Set<number>();
  function Page({ index }: { index: number }) {
    useSheetPageFocus(
      useCallback(() => {
        registered.add(index);
        return () => {
          registered.delete(index);
        };
      }, [index]),
    );
    return <View />;
  }
  const render = (active: boolean) => (
    <SourceSheetPager labels={['资料', '吐槽']} width={402} active={active}>
      {index => <Page index={index} />}
    </SourceSheetPager>
  );
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(render(true));
  });
  expect([...registered]).toEqual([0]);
  await Renderer.act(async () =>
    tree.root
      .findAllByProps({ accessibilityLabel: '吐槽' })
      .find(node => typeof node.props.onPress === 'function')!
      .props.onPress(),
  );
  expect([...registered]).toEqual([1]);
  await Renderer.act(async () => tree.update(render(false)));
  expect([...registered]).toEqual([]);
  await Renderer.act(async () => tree.update(render(true)));
  expect([...registered]).toEqual([1]);
  await Renderer.act(async () => tree.unmount());
  expect([...registered]).toEqual([]);
});

jest.mock('react-native-reanimated', () => require('../test-support/image-field-native-mock.cjs'));

it('updates the connected tab at the swipe midpoint and transfers scroll ownership at settlement', async () => {
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceSheetPager labels={['资料', '吐槽']} width={400} active>
        {index => <View testID={`page-${index}`} />}
      </SourceSheetPager>,
    );
  });
  const pager = tree.root.findAll(node =>
    typeof node.props.onScrollBeginDrag === 'function' &&
    typeof node.props.onMomentumScrollEnd === 'function' && node.props.pagingEnabled,
  )[0];
  const tab = () => tree.root.findAllByProps({ accessibilityLabel: '吐槽' })
    .find(node => typeof node.props.onPress === 'function')!;
  const scroll = (x: number) => ({ nativeEvent: { contentOffset: { x, y: 0 } } });
  await Renderer.act(async () => {
    pager.props.onScrollBeginDrag();
    pager.props.onScroll(scroll(199));
  });
  expect(tab().props.accessibilityState.selected).toBe(false);
  await Renderer.act(async () => pager.props.onScroll(scroll(201)));
  expect(tab().props.accessibilityState.selected).toBe(true);
  await Renderer.act(async () => {
    pager.props.onScrollEndDrag(scroll(201));
    pager.props.onMomentumScrollEnd(scroll(400));
  });
  expect(tab().props.accessibilityState.selected).toBe(true);
  await Renderer.act(async () => tree.unmount());
});

it('retains the selected page across resize and ignores the pre-resize offset', async () => {
  const render = (width: number, active = true) => (
    <SourceSheetPager labels={['概览', '日志']} width={width} active={active}>
      {index => <View testID={`page-${index}`} />}
    </SourceSheetPager>
  );
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(render(400)); });
  const pager = () => tree.root.findAllByProps({ pagingEnabled: true })[0].props;
  const tab = () => tree.root.findAllByProps({ accessibilityLabel: '日志' })
    .find(node => node.props.onPress)!;
  const event = (x: number) => ({ nativeEvent: { contentOffset: { x, y: 0 } } });
  await Renderer.act(async () => tab().props.onPress());
  await Renderer.act(async () => tree.update(render(850)));
  await Renderer.act(async () => pager().onScroll(event(400)));
  const nativeScroll = tree.root.findByType(ScrollView).instance;
  const restore = jest.spyOn(nativeScroll, 'scrollTo').mockImplementation(() => {});
  restore.mockClear();
  await Renderer.act(async () => pager().onContentSizeChange(800, 300));
  expect(restore).not.toHaveBeenCalled();
  await Renderer.act(async () => pager().onContentSizeChange(1700, 300));
  expect(restore).toHaveBeenLastCalledWith({ x: 850, animated: false });
  restore.mockRestore();

  expect(tab().props.accessibilityState.selected).toBe(true);
  await Renderer.act(async () => pager().onScroll(event(850)));
  await Renderer.act(async () => tree.update(render(850, false)));
  expect(pager().scrollEnabled).toBe(false);
  await Renderer.act(async () => pager().onMomentumScrollEnd(event(0)));
  await Renderer.act(async () => tree.update(render(850)));

  await Renderer.act(async () => {
    pager().onScroll(event(0));
    pager().onMomentumScrollEnd(event(0));
  });
  expect(tab().props.accessibilityState.selected).toBe(true);
  await Renderer.act(async () => tree.unmount());
});

it('commits a snapped drag with no momentum and preserves a pending native snap', async () => {
  const registered = new Set<number>();
  function Page({ index }: { index: number }) {
    useSheetPageFocus(useCallback(() => {
      registered.add(index);
      return () => { registered.delete(index); };
    }, [index]));
    return <View />;
  }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceSheetPager labels={['概览', '日志']} width={400} active>
        {index => <Page index={index} />}
      </SourceSheetPager>,
    );
  });
  const pager = () => tree.root.findAllByProps({ pagingEnabled: true })[0].props;
  const end = (x: number, target?: number) => ({
    nativeEvent: {
      contentOffset: { x, y: 0 },
      targetContentOffset: target === undefined ? undefined : { x: target, y: 0 },
    },
  });
  await Renderer.act(async () => {
    pager().onScrollBeginDrag();
    pager().onScrollEndDrag(end(400, 0));
  });
  expect([...registered]).toEqual([0]);
  await Renderer.act(async () => {
    pager().onScrollEndDrag(end(400));
  });
  expect([...registered]).toEqual([1]);
  await Renderer.act(async () => tree.unmount());
});

it('ignores the old momentum callback even after a new drag starts on the resized sheet', async () => {
  const render = (width: number) => (
    <SourceSheetPager labels={['概览', '日志']} width={width} active>
      {index => <View testID={`page-${index}`} />}
    </SourceSheetPager>
  );
  const scroll = (x: number) => ({ nativeEvent: { contentOffset: { x, y: 0 } } });
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(render(400)); });
  try {
    const pager = () => tree.root.findAllByProps({ pagingEnabled: true })[0].props;
    const oldEnd = pager().onMomentumScrollEnd;
    await Renderer.act(async () => pager().onScrollBeginDrag());
    await Renderer.act(async () => tree.update(render(850)));
    await Renderer.act(async () => {
      pager().onScrollBeginDrag();
      pager().onScrollEndDrag(scroll(425));
      oldEnd(scroll(400));
    });
    const tab = () => tree.root.findAllByProps({ accessibilityLabel: '日志' })
      .find(node => node.props.onPress)!;
    expect(tab().props.accessibilityState.selected).toBe(false);
    await Renderer.act(async () => {
      pager().onMomentumScrollEnd(scroll(850));
    });
    expect(tab().props.accessibilityState.selected).toBe(true);
  } finally {
    await Renderer.act(async () => tree.unmount());
  }
});

it('keeps the selected page when cover and return reuse the same width', async () => {
  const render = (active: boolean) => (
    <SourceSheetPager labels={['概览', '日志']} width={400} active={active}>
      {index => <View testID={`page-${index}`} />}
    </SourceSheetPager>
  );
  const scroll = (x: number) => ({ nativeEvent: { contentOffset: { x, y: 0 } } });
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(render(true)); });
  try {
    const pager = () => tree.root.findAllByProps({ pagingEnabled: true })[0].props;
    const tab = () => tree.root.findAllByProps({ accessibilityLabel: '日志' })
      .find(node => node.props.onPress)!;
    await Renderer.act(async () => tab().props.onPress());
    const oldScroll = pager().onScroll;
    const oldEnd = pager().onMomentumScrollEnd;
    await Renderer.act(async () => tree.update(render(false)));
    await Renderer.act(async () => tree.update(render(true)));
    await Renderer.act(async () => {
      pager().onScrollBeginDrag();
      pager().onScrollEndDrag(scroll(200));
      oldScroll(scroll(0));
      oldEnd(scroll(0));
    });
    expect(tab().props.accessibilityState.selected).toBe(true);
    await Renderer.act(async () => {
      pager().onMomentumScrollEnd(scroll(0));
    });
    expect(tab().props.accessibilityState.selected).toBe(false);
  } finally {
    await Renderer.act(async () => tree.unmount());
  }
});

it('ignores an interrupted fling ending while the next pointer is still dragging', async () => {
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceSheetPager labels={['概览', '日志']} width={400} active>
        {index => <View testID={`page-${index}`} />}
      </SourceSheetPager>,
    );
  });
  try {
    const events = tree.root.findAllByProps({ pagingEnabled: true })[0].props;
    const scroll = (x: number) => ({ nativeEvent: { contentOffset: { x, y: 0 } } });
    await Renderer.act(async () => {
      events.onScrollBeginDrag();
      events.onScrollEndDrag(scroll(250));
      events.onScrollBeginDrag();
      events.onMomentumScrollEnd(scroll(400));
    });
    const tab = () => tree.root.findAllByProps({ accessibilityLabel: '日志' })
      .find(node => node.props.onPress)!;
    expect(tab().props.accessibilityState.selected).toBe(false);
    await Renderer.act(async () => {
      events.onScrollEndDrag(scroll(275));
      events.onMomentumScrollEnd(scroll(400));
    });
    expect(tab().props.accessibilityState.selected).toBe(true);
  } finally {
    await Renderer.act(async () => tree.unmount());
  }
});

it('restores the comments tab and reports the new player page only after a swipe settles', async () => {
  let tree!: Renderer.ReactTestRenderer;
  const changed = jest.fn();
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourceSheetPager labels={['选集', '评论']} width={360} active initialIndex={1}
        onPageChanged={changed} renderHeader={index => <View testID={`player-header-${index}`} />}>
        {index => <View testID={`panel-${index}`} />}
      </SourceSheetPager>,
    );
  });
  expect(tree.root.findByProps({testID:'player-header-1'})).toBeDefined();
  const pager = tree.root.findAllByProps({pagingEnabled:true})[0].props;
  const pages = tree.root.findAll(node => /^panel-/.test(node.props.testID) && node.type === View);
  expect(require('react-native').StyleSheet.flatten(pager.style).width).toBe(360);
  expect(pages.map(page => page.props.testID)).toEqual(['panel-1', 'panel-0']);
  const event = (x:number) => ({nativeEvent:{contentOffset:{x,y:0}}});
  await Renderer.act(async()=>{
    pager.onScrollBeginDrag();
    pager.onScroll(event(205));
  });
  expect(tree.root.findByProps({testID:'player-header-0'})).toBeDefined();
  expect(changed).not.toHaveBeenCalled();
  await Renderer.act(async()=>{
    pager.onScrollEndDrag(event(205));
    pager.onMomentumScrollEnd(event(360));
  });
  expect(changed).toHaveBeenCalledTimes(1);
  expect(changed).toHaveBeenCalledWith(0);
  await Renderer.act(async()=>tree.unmount());
});

it('does not issue a stale landscape scroll before restoring the portrait comments offset', async () => {
  const render = (width: number) => (
    <SourceSheetPager labels={['选集', '评论']} initialIndex={1} width={width} active>
      {index => <View testID={`video-page-${index}`} />}
    </SourceSheetPager>
  );
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => { tree = Renderer.create(render(640)); });
  const scroll = jest.spyOn(tree.root.findByType(ScrollView).instance, 'scrollTo')
    .mockImplementation(() => {});
  try {
    const pager = tree.root.findAllByProps({ pagingEnabled: true })[0].props;
    await Renderer.act(async () => pager.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 0 } } }));
    scroll.mockClear();
    await Renderer.act(async () => tree.update(render(402)));
    expect(scroll.mock.calls).toEqual([[{ x: 0, animated: false }]]);
  } finally {
    scroll.mockRestore();
    await Renderer.act(async () => tree.unmount());
  }
});

it('requests the native player page immediately and lets a drag interrupt', async () => {
  const reduced = require('@/hooks/useReducedMotion').useReducedMotion;
  reduced.mockReturnValue(false);
  jest.useFakeTimers();
  let tree!: Renderer.ReactTestRenderer;
  let select!: (index: number) => void;
  let tab = 0;
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <SourceSheetPager labels={['选集', '评论']} width={320} active
          renderHeader={(value, change) => { tab = value; select = change; return null; }}>
          {index => <View testID={String(index)} />}
        </SourceSheetPager>,
      );
    });
    const scroll = jest.spyOn(tree.root.findByType(ScrollView).instance, 'scrollTo').mockImplementation(() => {});
    await Renderer.act(async () => select(1));
    expect(tab).toBe(1);
    expect(scroll).toHaveBeenLastCalledWith({ x: 320, animated: true });
    await Renderer.act(async () => select(0));
    expect(scroll).toHaveBeenLastCalledWith({ x: 0, animated: true });
    await Renderer.act(async () => tree.root.findAllByProps({ pagingEnabled: true })[0].props.onScrollBeginDrag());
    scroll.mockClear();
    await Renderer.act(async () => { jest.advanceTimersByTime(400); });
    expect(scroll).not.toHaveBeenCalled();
    scroll.mockRestore();
  } finally {
    if (tree) await Renderer.act(async () => tree.unmount());
    reduced.mockReturnValue(true);
    jest.useRealTimers();
  }
});
