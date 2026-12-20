/** These are retained real wire results,not Native iOS/Android acceptance.
 * Final verifier also pins the exact executed source and bridge dependencies. */
const comparison = require('../test-support/reference-results/idle166-real-comparison.json');
const sourceCases = require('../test-support/source-idle166/cases.json');
type WireRow = {
  id: string;
  kind: string;
  source: unknown;
  fetch: { differingFields: string[] };
  xhrJs: { differingFields: string[] };
};
const matching: WireRow[] = comparison.records.filter(
  (r: any) => r.kind === 'loopback' && r.id !== 'slow-headers',
);
it.each(matching)(
  '$id real Source client result matches both scoped target wire executions',
  (r: WireRow) => {
    for (const key of (['fetch', 'xhrJs'] as const))
      expect(r[key].differingFields).toEqual([]);
    const declared = sourceCases.find((c: any) => c.id === r.id);
    expect(r.source).toMatchObject(declared.expectedSource);
  },
);
it('keeps slow-header outcome and contract counterproof rather than classifying an unobserved TCP phase as Source', () => {
  expect(comparison.outcomeDifferences).toEqual({
    fetch: ['slow-headers'],
    xhrJs: ['slow-headers'],
  });
  const r = comparison.records.find((r: any) => r.id === 'slow-headers');
  expect(r.source).toMatchObject({ success: false, type: 'receiveTimeout' });
  expect(r.fetch.target.success).toBe(true);
  expect(r.xhrJs.target.success).toBe(true);
});
it('does not call the controlled-open Source reference a real target TCP phase comparison', () => {
  const r = comparison.records.find(
    (r: any) => r.id === 'connection-open-delay',
  );
  expect(r.source.type).toBe('connectionTimeout');
  expect(r.fetch.target).toBe(null);
  expect(r.xhrJs.target).toBe(null);
  expect(comparison.nativeAccepted).toBe(false);
});
it('records actual loopback requests and unmodified RN class base64/progress port configuration', () => {
  const receipt = require('../test-support/reference-results/idle166-server-receipt.json');
  expect(receipt.httpRequests).toBe(63);
  expect(receipt.bridgeCalls).toHaveLength(21);
  expect(
    receipt.bridgeCalls.every(
      (c: any) =>
        c.responseType === 'base64' &&
        c.incremental &&
        c.timeout === 0 &&
        c.credentials === false,
    ),
  ).toBe(true);
});
