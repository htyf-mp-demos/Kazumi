import {
  SourceDanmakuComposer,
  type SourceDanmakuDestination,
} from '@/services/source-danmaku-composer';
type Case = {
  id: string;
  message: string;
  playing: boolean;
  pauseOnEdit: boolean;
  focus: boolean;
  data: boolean;
  destination: SourceDanmakuDestination | null;
  room: string;
  session: boolean;
  active: boolean;
  route: boolean;
  username?: string;
  mode?: string;
  during?: string;
};
const cases: Case[] = require('../test-support/source-composer161/cases.json'),
  results: {
    id: string;
    events: unknown[];
    playing: boolean;
    ownsPause: boolean;
    hasFocus: boolean;
  }[] = require('../test-support/source-composer161/results.json');
test.each(cases)(
  'matches complete original submit/focus/ownership getters: $id',
  async c => {
    const events: unknown[] = [];
    let playing = c.playing,
      active = c.active,
      route = c.route,
      mounted = true,
      ticks = 0;
    const during = () => {
      if (c.during === 'expiry') ticks++;
      if (c.during === 'background') active = false;
      if (c.during === 'covered') route = false;
      if (c.during === 'dispose') mounted = false;
    };
    const composer = new SourceDanmakuComposer({
      isCurrent: () => mounted,
      expiryTicks: () => ticks,
      hasSession: () => c.session,
      playing: () => playing,
      pauseOnEdit: () => c.pauseOnEdit,
      lifecycleResumed: () => active,
      routeCurrent: () => route,
      pause: () => {
        events.push('pause');
        playing = false;
      },
      play: () => {
        events.push('play');
        playing = true;
      },
      unfocus: () => events.push('unfocus'),
      focusKeyboard: () => events.push('keyboard'),
      chooseDestination: async () => {
        events.push('sheet');
        during();
        return c.destination;
      },
      hasData: () => c.data,
      room: () => c.room,
      username: () => c.username,
      addCanvas: v =>
        events.push({
          text: v.text,
          color: v.color ?? '#ffffff',
          selfSend: v.selfSend ?? false,
          isColorful: v.isColorful ?? false,
          type: v.type === 4 ? 'bottom' : v.type === 5 ? 'top' : 'scroll',
          extra: v.extra ?? null,
        }),
      sendChat: message => {
        events.push('chat:' + message);
      },
      clearText: () => events.push('clear'),
      toast: s => events.push('toast:' + s),
      now: () => 1700,
    });
    if (c.focus) composer.focusChanged(true);
    if (c.mode === 'blur' || c.mode === 'outside') {
      during();
      if (c.mode === 'outside') {
        events.push('consume:' + composer.consumesOutsideTap);
        composer.outsideTap();
      } else {
        events.push('unfocus');
        composer.focusChanged(false);
      }
    } else await composer.submit(c.message);
    expect({
      id: c.id,
      events,
      playing,
      ownsPause: composer.ownsPause,
      hasFocus: composer.hasFocus,
    }).toEqual(results.find(v => v.id === c.id));
  },
);
const canvasCases: {
  id: string;
  rows: number;
  selfSend: boolean;
  full: boolean;
  running: boolean;
  mounted: boolean;
  type: 'scroll' | 'top' | 'bottom';
  hide: boolean;
  stroke: number;
  massive: boolean;
  safe: boolean;
}[] = require('../test-support/source-composer161/canvas-cases.json');
const canvasResults: {
  id: string;
  items: { row: number; width: number; text: string }[];
}[] = require('../test-support/source-composer161/canvas-results.json');
test.each(canvasCases)(
  'matches original complete canvas track admission geometry: $id',
  c => {
    const { DanmakuRuntime } = require('@/utils/danmaku-runtime');
    const engine = new DanmakuRuntime();
    const options = {
      width: 400,
      rows: c.rows,
      duration: 10,
      rate: 1,
      followSpeed: false,
      massive: c.massive,
      safeArea: c.safe,
    };
    if (c.full)
      for (let row = 0; row < c.rows; row++)
        engine.items.push({
          text: 'old',
          type: 1,
          row,
          textWidth: 100,
          progress: 0,
          elapsed: 0,
        });
    if (c.mounted && !c.hide)
      engine.add(
        {
          text: 'new',
          type: c.type === 'scroll' ? 1 : c.type === 'top' ? 5 : 4,
          color: '#fff',
          time: 0,
          source: 'canvas',
          selfSend: c.selfSend,
        },
        options,
        () => 100 + c.stroke,
        () => 0,
      );
    expect(
      engine.items
        .filter((v: { text: string }) => v.text === 'new')
        .map((v: { row: number; textWidth: number; text: string }) => ({
          row: v.row,
          width: v.textWidth,
          text: v.text,
        })),
    ).toEqual(canvasResults.find(v => v.id === c.id)!.items);
  },
);
const paintCases: {
  id: string;
  selfSend: boolean;
  glyphWidth: number;
  glyphHeight: number;
  stroke: number;
  dpr: number;
}[] = require('../test-support/source-composer161/paint-cases.json');
const paintResults: {
  id: string;
  widthPixels: number;
  heightPixels: number;
  ops: {
    op: string;
    x?: number;
    y?: number;
    bounds?: number[];
    stroke?: number;
    color?: number;
  }[];
}[] = require('../test-support/source-composer161/paint-results.json');
test.each(paintCases)(
  'matches complete original image painter geometry and DPR crop: $id',
  c => {
    const {
      sourceCanvasGlyphGeometry,
    } = require('@/utils/source-danmaku-glyph');
    const g = sourceCanvasGlyphGeometry(
        c.glyphWidth,
        c.glyphHeight,
        c.stroke,
        c.selfSend,
        c.dpr,
      ),
      expected = paintResults.find(v => v.id === c.id)!;
    expect(g.widthPixels).toBe(expected.widthPixels);
    expect(g.heightPixels).toBe(expected.heightPixels);
    const text = expected.ops.find(v => v.op === 'paragraph')!;
    expect([g.textX, g.textY]).toEqual([text.x, text.y]);
    if (c.selfSend) {
      const rect = expected.ops.find(v => v.op === 'rect')!;
      expect([0, 0, g.width, g.height]).toEqual(rect.bounds);
      expect(rect.stroke).toBe(c.stroke);
      expect(rect.color).toBe(0xff4caf50);
    }
  },
);
