import { receiveSourceXhrText } from '@/collector/http/source-xhr-text';
import { HttpReceiveTimeoutError } from '@/collector/http/source-site-errors';
const factory = () => {
  const x: any = {
    readyState: 0,
    status: 200,
    response: null,
    open: jest.fn(),
    setRequestHeader: jest.fn(),
    send: jest.fn(),
    abort: jest.fn(),
    getAllResponseHeaders: () => '',
  };
  return x;
};
test('actual response progress resets Source12s idle clock without a fifteen-second total budget', async () => {
  jest.useFakeTimers();
  const x = factory(),
    result = receiveSourceXhrText(
      'https://fixture.test/',
      { method: 'GET', headers: {} },
      undefined,
      () => x,
    ).catch(e => e);
  x.readyState = 2;
  x.onreadystatechange();
  await jest.advanceTimersByTimeAsync(9000);
  x.onprogress({ loaded: 1 });
  await jest.advanceTimersByTimeAsync(9000);
  expect(x.abort).not.toHaveBeenCalled();
  await jest.advanceTimersByTimeAsync(3000);
  expect(await result).toBeInstanceOf(HttpReceiveTimeoutError);
  jest.useRealTimers();
});
