import {
  parseSourcePlayerLog,
  SourcePlayerLogFollow,
} from '@/utils/source-player-details';
type Frame = {
  count: number;
  mounted?: boolean;
  clients?: boolean;
  max?: number;
  pixels?: number;
};
type Case = { id: string; kind: string; raw: string; frames: Frame[] };
const cases: Case[] = require('../test-support/source-details162/cases.json');
const results: {
  id: string;
  entry?: unknown;
  frames?: unknown;
}[] = require('../test-support/source-details162/results.json');
test.each(cases)(
  'complete original log entry / post-frame follow: $id',
  (c: Case) => {
    const expected = results.find(r => r.id === c.id);
    if (c.kind === 'entry')
      expect(parseSourcePlayerLog(c.raw)).toEqual(expected!.entry);
    else {
      const follow = new SourcePlayerLogFollow();
      expect(
        c.frames.map(f => {
          const jump = follow.afterFrame(
            f.count,
            f.mounted ?? true,
            f.clients ?? true,
            f.max ?? 1000,
            f.pixels ?? 0,
          );
          return {
            initial: follow.initial,
            last: follow.last,
            jumps: jump === null ? [] : [jump],
          };
        }),
      ).toEqual(expected!.frames);
    }
  },
);
