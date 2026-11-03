import { SourceRangeInteraction } from '@/utils/source-range-interaction';
import cases from '../test-support/source-range-interaction/cases.json';
import results from '../test-support/source-range-interaction/results.json';

const rounded = (value: unknown) =>
  JSON.parse(
    JSON.stringify(value, (_key, item) =>
      typeof item === 'number' ? Math.round(item * 1e9) / 1e9 : item,
    ),
  );

test('Source interaction methods match controlled rebuild/stale values, overlap, timers, interruption and reduced controllers', () => {
  jest.useFakeTimers();
  try {
    for (const [index, row] of cases.entries()) {
      jest.setSystemTime(0);
      let values = {
        start: row.values[0],
        end: row.values[1],
        width: row.width,
        divisions: row.divisions,
      };
      const events: unknown[][] = [];
      const interaction = new SourceRangeInteraction({
        now: () => Date.now(),
        values: () => values,
        reduced: () => row.reduced,
        changed: next => {
          events.push([Date.now(), 'changed', ...next]);
          if (row.rebuild) values = { ...values, start: next[0], end: next[1] };
        },
        started: next => events.push([Date.now(), 'started', ...next]),
        ended: next => events.push([Date.now(), 'ended', ...next]),
        focus: thumb => events.push([Date.now(), 'focus', thumb]),
        motion: (name, command) =>
          events.push([
            Date.now(),
            'motion',
            name,
            command.from,
            command.to,
            command.duration,
          ]),
      });
      const steps = [];
      for (const step of row.steps) {
        jest.advanceTimersByTime(step.at - Date.now());
        switch (step.kind) {
          case 'start':
            interaction.start(step.value!);
            break;
          case 'update':
            interaction.update(step.value!, step.dx!);
            break;
          case 'end':
            interaction.end();
            break;
          case 'values':
            values = { ...values, start: step.start!, end: step.end! };
            break;
          case 'dispose':
            interaction.dispose();
            break;
        }
        steps.push({
          ...interaction.snapshot(),
          values: [values.start, values.end],
          events: [...events],
        });
      }
      expect(rounded({ name: row.name, steps })).toEqual(
        rounded(results[index]),
      );
      interaction.dispose();
    }
  } finally {
    jest.useRealTimers();
  }
});
