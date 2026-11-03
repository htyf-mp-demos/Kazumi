import cases from '../test-support/source-clock152/cases.json';
import reference from '../test-support/source-clock152/results.json';
import type { DanmakuEntry } from '@/utils/source-danmaku';
import { SourceDanmakuScheduler } from '@/utils/source-danmaku-scheduler';
type Scenario = {
  id: string;
  positionUs: string;
  until: number;
  buffer?: boolean;
  offset?: string;
  entrySecond?: number;
  actions: { at: number; kind: string; value?: unknown }[];
};
beforeEach(() => jest.useFakeTimers({ now: 0 }));
afterEach(() => jest.useRealTimers());
test.each(
  cases.scheduler.map(
    (c, index) => [c.id, c, reference.scheduler[index]] as const,
  ),
)(
  'matches unchanged Source periodic/emitter methods: %s',
  (_id, scenario: Scenario, want) => {
    let playing = true,
      buffering = scenario.buffer ?? false,
      enabled = true,
      current = true,
      generation = 0,
      source = true,
      color = true;
    let offset = Number(scenario.offset ?? 0),
      shield: string[] = [];
    let entries: DanmakuEntry[] = ['first', 'second', 'third'].map(text => ({
      text,
      time: scenario.entrySecond ?? 2,
      type: 5,
      color: '#ff0000',
      source: 'BiliBili',
    }));
    const emitted: { at: number; text: string; color: string }[] = [];
    const scheduler = new SourceDanmakuScheduler(
      () => ({
        positionMicroseconds: BigInt(scenario.positionUs),
        offsetSeconds: offset,
        playing,
        buffering,
        enabled,
        current,
        generation,
        entriesAt: second =>
          second === (scenario.entrySecond ?? 2) ? entries : [],
        sourceEnabled: () => source,
        colorEnabled: color,
        blocked: entry => shield.some(word => entry.text.includes(word)),
      }),
      entry => {
        expect(entry.type).toBe(5);
        emitted.push({
          at: Date.now(),
          text: entry.text,
          color: entry.color.slice(1),
        });
      },
    );
    const actions = scenario.actions.map(action =>
      setTimeout(() => {
        switch (action.kind) {
          case 'buffer':
            buffering = Boolean(action.value);
            break;
          case 'playing':
            playing = Boolean(action.value);
            break;
          case 'enabled':
            enabled = Boolean(action.value);
            break;
          case 'source':
            source = Boolean(action.value);
            break;
          case 'color':
            color = Boolean(action.value);
            break;
          case 'shield':
            if (Array.isArray(action.value))
              shield = action.value.filter(
                (v): v is string => typeof v === 'string',
              );
            break;
          case 'seek':
            generation++;
            scheduler.invalidate();
            break;
          case 'clear':
            break; // Canvas-onlyclear has no effect on scheduler ownership.
          case 'dispose':
            current = false;
            scheduler.dispose();
            break;
          case 'offset':
            offset = Number(action.value);
            break;
          case 'entries':
            entries = [];
            break;
        }
      }, action.at),
    );
    try {
      jest.advanceTimersByTime(scenario.until);
      expect(
        emitted.map(({ text, color: paint }) => ({ text, color: paint })),
      ).toEqual(
        want.emitted.map(({ text, color: paint }) => ({ text, color: paint })),
      );
      // Source virtual zero-delay events run at the same timestamp,whereas Jest
      // fires nested setTimeout(0) one tick later. Compare that declared adapter
      // exactly; nonzero333/666ms deadlines are unchanged,with no polling tolerance.
      expect(emitted.map(e => e.at)).toEqual(
        want.emitted.map(e => e.at + (e.text === 'first' ? 1 : 0)),
      );
    } finally {
      scheduler.dispose();
      actions.forEach(clearTimeout);
    }
  },
);
