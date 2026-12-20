import { targetOperation } from '../test-support/source-xpath172/target-operation';
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const groups = [
  'source-xpath172',
  'source-xpath172-extra',
  'source-xpath172-expression',
  'source-xpath172-numeric',
  'source-xpath172-properties',
  'source-xpath172-document',
];
for (const group of groups) {
  const cases: any[] = require(`../test-support/${group}/cases.json`),
    source: any[] = require(`../test-support/${group}/source-results.json`);
  test.each(cases)(`${group} original Dart VM contract: $id`, c => {
    const expected = { ...source.find(r => r.id === c.id) };
    delete expected.id;
    expect(targetOperation(c)).toEqual(expected);
  });
}
test('keeps historical XPath failures and discarded compiler attempts separate from current parity', () => {
  const old = require('../test-support/reference-results/xpath172-comparison-before.json');
  expect(old.mode).toBe('legacy171-archived-parser');
  expect(old.differences).toHaveLength(94);
  for (const group of [
    'xpath172',
    'xpath172-extra',
    'xpath172-expression',
    'xpath172-numeric',
    'xpath172-properties',
    'xpath172-document',
  ]) {
    const proof = require(
      `../test-support/reference-results/${group}-comparison.json`,
    );
    expect(proof.differences).toEqual([]);
    expect(proof.nativeAccepted).toBe(false);
  }
});
