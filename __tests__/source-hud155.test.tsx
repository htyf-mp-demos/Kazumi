type SourceCase = { id: string | number; [key: string]: any };
import React from 'react';
import Renderer from 'react-test-renderer';
import { AppIcon } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import {
  SourcePlayerSpeedHud,
  SourcePlayerAdjustmentHud,
  SourcePlayerSeekHud,
} from '@/components/SourcePlayerHuds';
import { sourceHudTrack, sourceSeekHud } from '@/utils/source-player-hud';
const cases: {
    hud: SourceCase[];
    geometry: SourceCase[];
  } = require('../test-support/source-hud155/cases.json'),
  reference = require('../test-support/source-hud155/results.json');
jest.mock('@/components/AppIcon', () => ({ AppIcon: () => null }));
let tree: Renderer.ReactTestRenderer;
beforeEach(() => jest.useFakeTimers());
afterEach(async () => {
  await Renderer.act(async () => tree?.unmount());
  jest.useRealTimers();
});
test.each(cases.hud)(
  'matches actual Source HUD getters/retained visible model: $id',
  async (c: any) => {
    let props = { visible: false, ...c.initial };
    const expected = reference.hud.find((x: any) => x.id === c.id).snapshots;
    const node = () =>
      c.kind === 'speed' ? (
        <SourcePlayerSpeedHud visible={props.visible} speed={props.value} />
      ) : c.kind === 'seek' ? (
        <SourcePlayerSeekHud
          visible={props.visible}
          current={props.current}
          player={props.player}
          duration={props.duration}
          direction={props.direction}
          cancelPending={props.cancel}
        />
      ) : (
        <SourcePlayerAdjustmentHud
          visible={props.visible}
          type={c.kind}
          value={props.value}
        />
      );
    const check = async (index: number) => {
      await Renderer.act(async () => {
        jest.advanceTimersByTime(240);
      });
      const e = expected[index],
        texts = tree.root.findAllByType(FlutterText).map(v => v.props.children);
      if (c.kind === 'speed') expect(texts).toContain(e.text);
      else if (c.kind === 'seek') {
        const m = sourceSeekHud(
          e.current,
          e.player,
          e.duration,
          e.direction,
          e.cancel,
        );
        expect(m.forward).toBe(e.forward);
        expect(m.progress).toBe(e.progress);
        expect(m.primary).toBe(e.cancel ? '松开取消' : e.offset);
        expect(texts).toEqual([m.primary, m.secondary]);
      } else
        expect(tree.root.findAllByType(AppIcon).map(v => v.props.name)).toEqual(
          [e.icon],
        );
    };
    await Renderer.act(async () => {
      tree = Renderer.create(node());
    });
    await check(0);
    for (const [i, step] of c.steps.entries()) {
      props = { ...props, ...step };
      await Renderer.act(async () => tree.update(node()));
      await check(i + 1);
    }
  },
);
test.each(cases.geometry.map((c: any, i: number) => ({ ...c, id: i })))(
  'matches unchanged Source HudSlider preferred rect and clipped segment paint: $id',
  (c: any) => {
    const e = reference.geometry[c.id],
      g = sourceHudTrack(c.width, c.height, c.progress, c.rtl);
    expect([g.effectiveLeft, g.top, g.effectiveRight, g.bottom]).toEqual(
      e.preferred,
    );
    expect(g.thumb).toBe(e.thumb);
    const paint = [];
    if (g.leftEnd > g.left) {
      const w = Math.max(14, g.leftEnd - g.left);
      paint.push({
        clip: [g.left, g.top, g.leftEnd, g.bottom],
        rect: [g.left, g.top, g.left + w, g.bottom],
        radii: [12, 2, 2, 12],
        color: g.rtl ? 'inactive' : 'active',
      });
    }
    if (g.right > g.rightStart) {
      const w = Math.max(14, g.right - g.rightStart);
      paint.push({
        clip: [g.rightStart, g.top, g.right, g.bottom],
        rect: [g.right - w, g.top, g.right, g.bottom],
        radii: [2, 12, 12, 2],
        color: g.rtl ? 'active' : 'inactive',
      });
    }
    expect(paint).toEqual(e.paint);
  },
);

test('the rounded Source clip encloses the decorated surface including both shadows', async () => {
  await Renderer.act(async () => {
    tree = Renderer.create(
      <SourcePlayerAdjustmentHud visible type="volume" value={50} />,
    );
  });
  const decorated = tree.root.findAll(
    n => typeof n.type === 'string' && n.props.style?.boxShadow,
  )[0];
  let clip = decorated.parent;
  while (clip?.props.style?.boxShadow) clip = clip.parent;
  expect(clip?.props.style).toMatchObject({
    borderRadius: 30,
    overflow: 'hidden',
  });
  expect(decorated.props.style.boxShadow).toHaveLength(2);
});
test('outgoing AnimatedSwitcher glyph retains its old foreground color across an icon/type change', async () => {
  const colors = require('@/theme/colors');
  const palette = colors.materialPalette('#6750a4', false);
  const spy = jest.spyOn(colors, 'useThemeColors').mockReturnValue({
    ...palette,
    onTertiary: '#ff0000',
    onPrimary: '#0000ff',
  });
  try {
    await Renderer.act(async () => {
      tree = Renderer.create(
        <SourcePlayerAdjustmentHud visible type="brightness" value={0.8} />,
      );
    });
    await Renderer.act(async () =>
      tree.update(
        <SourcePlayerAdjustmentHud visible type="volume" value={80} />,
      ),
    );
    const glyphs = tree.root
      .findAllByType(AppIcon)
      .map(n => ({ name: n.props.name, color: n.props.color }));
    expect(glyphs).toContainEqual({ name: 'brightnessHigh', color: '#ff0000' });
    expect(glyphs).toContainEqual({ name: 'volumeUp', color: '#0000ff' });
  } finally {
    spy.mockRestore();
  }
});
