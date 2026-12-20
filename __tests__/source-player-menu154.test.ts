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
// Old snapshot predates Flutter's replacement of the shader submenu with a dialog.
const currentMenu = (items: { label: string }[]) =>
  items.map(item =>
    item.label === '超分辨率' ? { label: item.label, selected: null } : item,
  );
const inputs = cases.menu.filter(c =>
  ['compact-1.0', 'wide-1.0', 'compact-1.75', 'wide-1.75'].includes(c.id),
);
test.each(inputs)('original menu topology and selected speed: $id', c => {
  const state: SourcePlayerMenuState = {
    compact: c.compact,
    aspect: 1,
    rate: c.rate ?? 1,
    timer: { active: false, minutes: 0, remaining: 0 },
  };
  const noop = () => {};
  const actions: SourcePlayerMenuActions = {
    aspect: noop,
    rate: noop,
    destination: noop,
    timer: noop,
    customTimer: noop,
  };
  expect(tree(sourcePlayerMenuItems(state, actions))).toEqual(
    currentMenu(reference.menu.find(v => v.id === c.id)!.snapshots[0].items),
  );
});
test('source choice requests update current selection and retain engine mode until actually applied', () => {
  const state: SourcePlayerMenuState = {
      compact: true,
      aspect: 1,
      rate: 1,
      timer: { active: false, minutes: 0, remaining: 0 },
    },
    requested: string[] = [];
  const actions: SourcePlayerMenuActions = {
    aspect: v => {
      state.aspect = v;
    },
    rate: v => {
      state.rate = v;
    },
    destination: value => requested.push(value),
    timer: () => {},
    customTimer: () => {},
  };
  const expected = reference.menu.find(c => c.id === 'choice-actions')!;
  for (const [i, labels] of [
    ['视频比例', '4:3'],
    ['倍速', '1.75x'],
  ].entries()) {
    const items = sourcePlayerMenuItems(state, actions);
    items
      .find(v => v.label === labels[0])!
      .children!.find(v => v.label === labels[1])!.onPress!();
    expect(tree(sourcePlayerMenuItems(state, actions))).toEqual(
      currentMenu(expected.snapshots[i + 1].items),
    );
  }
  const dialog = sourcePlayerMenuItems(state, actions).find(
    v => v.label === '超分辨率',
  )!;
  expect(dialog.children).toBeUndefined();
  dialog.onPress!();
  expect(requested).toEqual(['super']);
});
test('every original destination has its own request instead of mutating playback choices', () => {
  const destinations: string[] = [],
    state: SourcePlayerMenuState = {
      compact: true,
      aspect: 1,
      rate: 1,
      timer: { active: false, minutes: 0, remaining: 0 },
    };
  const noop = () => {},
    actions: SourcePlayerMenuActions = {
      aspect: noop,
      rate: noop,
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
