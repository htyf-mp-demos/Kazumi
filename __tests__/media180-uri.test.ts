import * as media from '@/collector/webview/decode-video-source';

type ReferenceCase = { id: string; op: string; value: string };
type ReferenceResult = {
  id: string;
  success: boolean;
  value?: string;
  type?: string;
  error?: string;
};
const cases: ReferenceCase[] = require('../test-support/source-media180/extended/cases.json');
const reference: ReferenceResult[] = require('../test-support/source-media180/extended/source-results.json');

test.each(cases.filter(c => c.op !== 'legacy'))(
  'actual Dart URI reference: $id',
  item => {
    const expected = reference.find(r => r.id === item.id)!;
    let actual: ReferenceResult;
    try {
      actual = {
        id: item.id,
        success: true,
        value:
          item.op === 'encode'
            ? media.encodeVideoSource(item.value)
            : media.decodeVideoSource(item.value),
      };
    } catch (error) {
      actual = {
        id: item.id,
        success: false,
        type: (error as Error).name,
        error: String(error),
      };
    }
    expect(actual).toEqual(expected);
  },
);
