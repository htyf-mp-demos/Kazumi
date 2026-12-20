import { targetOperation } from '../test-support/source-xpath172/target-operation';
jest.mock('@/services/logger', () => ({ log: jest.fn() }));
const cases: any[] = require('../test-support/source-provider173/expression/cases.json');
const source: any[] = require('../test-support/source-provider173/expression/source-results.json');
test.each(cases)('actual original compound string escape: $id', c => {
  const expected = { ...source.find(v => v.id === c.id) };
  delete expected.id;
  expect(targetOperation(c)).toEqual(expected);
});
test('retains the seven actual original escape-condition counterexamples', () => {
  const before = require('../test-support/reference-results/provider173/superseded-expression-before/comparison.json');
  expect(before.differences).toHaveLength(7);
  expect(
    before.records.find((r: any) => r.id === 'vertical-tab').source.nodes,
  ).toEqual([]);
  expect(
    before.records.find((r: any) => r.id === 'vertical-tab').target.nodes,
  ).toHaveLength(1);
});
