import {
  parseSourceSyncplayEndpoint,
  sourceSyncplayRoomError,
  sourceSyncplayUsernameError,
  generateSourceSyncplayRoom,
  generateSourceSyncplayUsername,
  SourceSyncplayCopy,
} from '@/utils/source-syncplay-ui';
type Case = {
  id: string;
  kind: string;
  value: string | null;
  draws: number[];
  actions: [string, (number | string)?][];
};
const cases: Case[] = require('../test-support/source-syncui164/cases.json');
const results: {
  id: string;
  result: unknown;
}[] = require('../test-support/source-syncui164/results.json');
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());
test.each(cases)('matches complete original Syncplay UI method: $id', c => {
  let result: unknown;
  if (c.kind === 'endpoint') result = parseSourceSyncplayEndpoint(c.value!);
  else if (c.kind === 'room') result = sourceSyncplayRoomError(c.value);
  else if (c.kind === 'username') result = sourceSyncplayUsernameError(c.value);
  else if (c.kind.startsWith('random-')) {
    let cursor = 0;
    const bounds: number[] = [],
      draw = (max: number) => {
        bounds.push(max);
        return c.draws[cursor++ % c.draws.length] % max;
      };
    result = {
      value:
        c.kind === 'random-room'
          ? generateSourceSyncplayRoom(draw)
          : generateSourceSyncplayUsername(draw),
      bounds,
    };
  } else {
    const clipboard: string[] = [],
      copy = new SourceSyncplayCopy(
        '11111111',
        value => clipboard.push(value),
        () => {},
      ),
      copied: boolean[] = [];
    for (const [a, b] of c.actions) {
      if (a === 'copy') copy.copy();
      if (a === 'change') copy.update(b as string);
      if (a === 'time') jest.advanceTimersByTime(b as number);
      if (a === 'dispose') copy.dispose();
      copied.push(copy.copied);
    }
    result = { copied, clipboard };
    copy.dispose();
  }
  expect(result).toEqual(results.find(row => row.id === c.id)!.result);
});
