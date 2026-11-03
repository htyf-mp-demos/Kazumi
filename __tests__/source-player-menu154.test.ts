import {
  sourcePlayerMenuItems,
  type SourcePlayerMenuActions,
  type SourcePlayerMenuState,
} from '@/utils/source-player-menu';
import type { MaterialMenuItem } from '@/components/MaterialMenu';
import cases from '../test-support/source-menu154/cases.json';
import reference from '../test-support/source-menu154/results.json';
const tree = (items: MaterialMenuItem[]): object[] =>
  items.map(v =>
    v.children
      ? { label: v.label, children: tree(v.children) }
      : { label: v.label, selected: v.selected ?? null },
  );
const inputs = cases.menu.filter(c =>
  ['compact-1.0', 'wide-1.0', 'compact-1.75', 'wide-1.75'].includes(c.id),
);
test.each(inputs)('original menu topology and selected speed: $id', c => {
  const state: SourcePlayerMenuState = {
    compact: c.compact,
    aspect: 1,
    rate: c.rate ?? 1,
    superResolution: 1,
    timer: { active: false, minutes: 0, remaining: 0 },
  };
  const noop = () => {};
  const actions: SourcePlayerMenuActions = {
    aspect: noop,
    rate: noop,
    superResolution: noop,
    destination: noop,
    timer: noop,
    customTimer: noop,
  };
  expect(tree(sourcePlayerMenuItems(state, actions))).toEqual(
    reference.menu.find(v => v.id === c.id)!.snapshots[0].items,
  );
});
test('source choice requests update current selection and retain engine mode until actually applied', () => {
  const state: SourcePlayerMenuState = {
      compact: true,
      aspect: 1,
      rate: 1,
      superResolution: 1,
      timer: { active: false, minutes: 0, remaining: 0 },
    },
    requested: number[] = [];
  const actions: SourcePlayerMenuActions = {
    aspect: v => {
      state.aspect = v;
    },
    rate: v => {
      state.rate = v;
    },
    superResolution: v => {
      requested.push(v);
    },
    destination: () => {},
    timer: () => {},
    customTimer: () => {},
  };
  const expected = reference.menu.find(c => c.id === 'choice-actions')!;
  for (const [i, labels] of [
    ['视频比例', '4:3'],
    ['倍速', '1.75x'],
    ['超分辨率', '质量档'],
  ].entries()) {
    const items = sourcePlayerMenuItems(state, actions);
    items
      .find(v => v.label === labels[0])!
      .children!.find(v => v.label === labels[1])!.onPress!();
    expect(tree(sourcePlayerMenuItems(state, actions))).toEqual(
      expected.snapshots[i + 1].items,
    );
  }
  expect(requested).toEqual([3]);
});
test('every original destination has its own request instead of mutating playback choices', () => {
  const destinations: string[] = [],
    state: SourcePlayerMenuState = {
      compact: true,
      aspect: 1,
      rate: 1,
      superResolution: 1,
      timer: { active: false, minutes: 0, remaining: 0 },
    };
  const noop = () => {},
    actions: SourcePlayerMenuActions = {
      aspect: noop,
      rate: noop,
      superResolution: noop,
      destination: v => destinations.push(v),
      timer: noop,
      customTimer: noop,
    };
  const items = sourcePlayerMenuItems(state, actions);
  for (const label of [
    '一起看',
    '弹幕切换',
    '弹幕设置',
    '视频详情',
    '远程投屏',
    '外部播放',
  ])
    items.find(v => v.label === label)!.onPress!();
  expect(destinations).toEqual([
    'sync',
    'source',
    'settings',
    'info',
    'cast',
    'external',
  ]);
  expect(state.aspect).toBe(1);
  expect(state.rate).toBe(1);
});

test.each(cases.menu.filter(c => c.id.startsWith('remote-')))(
  'actual original remote pause/completion ownership: $id',
  async c => {
    const { runSourceRemoteMenuAction } = require('@/utils/source-player-menu');
    let playing = 'playing' in c ? c.playing : true,
      current = true;
    let complete!: () => void;
    let job: Promise<void> | undefined;
    const events: string[] = [],
      snapshots = [playing];
    const expected = reference.menu.find(v => v.id === c.id)!;
    for (const op of c.ops) {
      if ('press' in op && op.press)
        job = runSourceRemoteMenuAction({
          playing,
          pause: () => {
            playing = false;
            events.push('pause');
          },
          resume: () => {
            playing = true;
            events.push('play');
          },
          isCurrent: () => current,
          show: () => {
            events.push('cast');
            return new Promise<void>(resolve => {
              complete = resolve;
            });
          },
        });
      if ('unmount' in op && op.unmount) current = false;
      if ('remoteComplete' in op && op.remoteComplete) {
        complete();
        await job;
      }
      snapshots.push(playing);
    }
    expect(snapshots).toEqual(expected.snapshots.map(v => v.playing));
    expect(events).toEqual(expected.events.map(e => e.event));
  },
);
