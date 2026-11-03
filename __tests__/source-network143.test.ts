import { HttpClient } from '@/collector/http/http-client';
import { requestSourceSiteText } from '@/collector/http/source-site-request';
import { apiRequest } from '@/collector/engine/api-stage';
import { createEmptyPluginRule } from '@/collector/models/plugin-rule';
const source = require('../test-support/source-network143/source-results-before-cancel.json');
const url = 'https://fixture.test/lookup';
afterEach(() => {
  jest.restoreAllMocks();
  jest.useRealTimers();
});
const cases = ['before', 'fetch', 'body'].flatMap(phase =>
  ['default', 'string', 'error'].map(reason => ({ phase, reason })),
);
it.each(cases)(
  'publishes the actual Source cancellation contract at $phase with $reason reason, consumes late work and clears timers',
  async c => {
    jest.useFakeTimers();
    const owner = new AbortController(),
      reason =
        c.reason === 'default'
          ? undefined
          : c.reason === 'string'
            ? 'private caller detail'
            : new Error('private caller detail');
    const cancel = () =>
      reason === undefined ? owner.abort() : owner.abort(reason);
    let finishFetch!: (r: Response) => void, finishBody!: (s: string) => void;
    const text = jest.fn(
      () =>
        new Promise<string>(resolve => {
          finishBody = resolve;
        }),
    );
    const fetch = jest.spyOn(globalThis, 'fetch').mockImplementation(() =>
      c.phase === 'fetch'
        ? new Promise<Response>(resolve => {
            finishFetch = resolve;
          })
        : Promise.resolve({
            ok: true,
            status: 200,
            text,
          } as unknown as Response),
    );
    if (c.phase === 'before') cancel();
    const result = new HttpClient()
      .getText(url, {}, owner.signal)
      .catch(e => e);
    for (let i = 0; i < 8; i++) await Promise.resolve();
    if (c.phase !== 'before') cancel();
    const error = await result,
      ref = source.find((r: any) => r.id === 'cancel-headers');
    expect({
      type: error.type,
      message: error.message,
      text: String(error),
    }).toEqual({ type: ref.type, message: ref.message, text: ref.text });
    expect(error.rawError).toEqual({
      kind: 'fetchCancelled',
      url,
      cause: owner.signal.reason,
    });
    expect(fetch).toHaveBeenCalledTimes(c.phase === 'before' ? 0 : 1);
    expect(jest.getTimerCount()).toBe(0);
    if (finishFetch)
      finishFetch({ ok: true, status: 200, text } as unknown as Response);
    if (finishBody) finishBody('late');
    for (let i = 0; i < 8; i++) await Promise.resolve();
    if (c.phase === 'fetch') expect(text).not.toHaveBeenCalled();
    expect(jest.getTimerCount()).toBe(0);
  },
);
it('does not relabel the unresolved pre-header budget as an owner cancellation', async () => {
  jest.useFakeTimers();
  const owner = new AbortController();
  jest
    .spyOn(globalThis, 'fetch')
    .mockImplementation(() => new Promise(() => {}));
  const result = requestSourceSiteText(
    url,
    { method: 'GET', headers: {} },
    owner.signal,
  ).catch(e => e);
  await jest.advanceTimersByTimeAsync(24000);
  const error = await result;
  expect(owner.signal.aborted).toBe(false);
  expect(error.type).not.toBe('cancel');
  expect(error.rawError?.kind).not.toBe('fetchCancelled');
  expect(jest.getTimerCount()).toBe(0);
});
it('the actual API request exposes Source cancellation without publishing a late raw response', async () => {
  const owner = new AbortController(),
    publish = jest.fn();
  let complete!: (s: string) => void;
  jest.spyOn(globalThis, 'fetch').mockResolvedValue({
    ok: true,
    status: 200,
    text: () =>
      new Promise<string>(resolve => {
        complete = resolve;
      }),
  } as unknown as Response);
  const rule = {
    ...createEmptyPluginRule(),
    name: 'fixture',
    baseUrl: 'https://fixture.test',
  };
  const result = apiRequest(rule, { url }, {}, owner.signal, publish).catch(
    e => e,
  );
  for (let i = 0; i < 10; i++) await Promise.resolve();
  owner.abort(new Error('private caller detail'));
  const error = await result,
    ref = source.find((r: any) => r.id === 'cancel-body');
  expect(error).toMatchObject({ type: ref.type });
  expect(String(error)).toBe(ref.text);
  complete('{"late":1}');
  for (let i = 0; i < 8; i++) await Promise.resolve();
  expect(publish).not.toHaveBeenCalled();
});
