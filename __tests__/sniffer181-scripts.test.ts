import * as builders from '@/collector/webview/sniffer-scripts';
const cases: {
  id: string;
}[] = [
  ...require('../test-support/source-sniffer181/cases.json'),
  ...require('../test-support/source-sniffer181/frame-cases.json'),
];
const source: {
  selected: { id: string };
}[] = [
  ...require('../test-support/source-sniffer181/source-results.json'),
  ...require('../test-support/source-sniffer181/frame-source-results.json'),
];
const { run } = require('../test-support/source-sniffer181/runtime.cjs');

test.each(cases)('complete original mobile scripts: $id', async item => {
  const result = await run(item, builders);
  const expected: any = source.find(s => s.selected.id === item.id)!.selected;
  if (item.id === 'ios-xhr-reopen' || item.id === 'android-xhr-reopen') {
    // Source emits a stale candidate before the current response on reuse.
    expect(expected.videos).toEqual(['https://cdn.test/one', 'https://cdn.test/two']);
    expect(result.selected).toEqual({
      ...expected,
      bridge: expected.bridge.filter((event: { payload: string }) =>
        !event.payload.endsWith('https://cdn.test/one')),
      videos: ['https://cdn.test/two'],
    });
  } else if (item.id === 'ios-source-attribute-only' || item.id === 'android-source-attribute-only') {
    // The Flutter observer misses late <source> changes; retain its recorded
    // baseline while checking the intentional target-side recovery.
    expect(expected.videos).toEqual([]);
    expect(result.selected).toEqual({
      ...expected,
      bridge: [...expected.bridge,
        { type: 'log', payload: 'Scanning video element for source URL' },
        { type: 'log', payload: 'VIDEO source found (source tag): https://cdn.test/late.mp4' },
        { type: 'video', payload: 'https://cdn.test/late.mp4' },
      ],
      videos: ['https://cdn.test/late.mp4'],
      observers: item.id.startsWith('android')
        ? expected.observers.map((observer: object) => ({ ...observer, active: false, disconnects: 1 }))
        : expected.observers,
    });
  } else expect(result.selected).toEqual(expected);
});
