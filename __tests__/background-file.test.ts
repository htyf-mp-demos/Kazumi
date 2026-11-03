import {
  createDownloadTask,
  getExistingDownloadTasks,
  completeHandler,
} from '@kesha-antonov/react-native-background-downloader';
import {
  backgroundFile,
  removeBackgroundFiles,
} from '@/services/background-file';
import { DownloadHttpError } from '@/services/download-errors';
function native(id: string, metadata: any = {}) {
  const task: any = {
    id,
    metadata,
    state: 'PENDING',
    bytesDownloaded: 0,
    bytesTotal: 100,
    start: jest.fn(() => {
      task.state = 'DOWNLOADING';
    }),
    pause: jest.fn(async () => {
      task.state = 'PAUSED';
    }),
    resume: jest.fn(async () => {
      task.state = 'DOWNLOADING';
    }),
    stop: jest.fn(async () => {
      task.state = 'STOPPED';
    }),
  };
  task.progress = jest.fn((handler: any) => {
    task.progressHandler = handler;
    return task;
  });
  task.done = jest.fn((handler: any) => {
    task.doneHandler = handler;
    return task;
  });
  task.error = jest.fn((handler: any) => {
    task.errorHandler = handler;
    return task;
  });
  return task;
}
async function until(check: () => boolean) {
  for (let i = 0; i < 50; i++) {
    if (check()) return;
    await new Promise(resolve => setTimeout(resolve, 1));
  }
  throw new Error('native task did not start');
}
it('pauses and resumes the same native transfer with headers while leaving foreign host jobs untouched', async () => {
  const foreign = native('foreign', {
    owner: 'another-mini-app',
    path: '/docs/other.part',
  });
  let task: any;
  jest.mocked(getExistingDownloadTasks).mockResolvedValue([foreign]);
  jest.mocked(createDownloadTask).mockImplementation((opts: any) => {
    task = native(opts.id, opts.metadata);
    return task;
  });
  const signal = new AbortController();
  const progress = jest.fn();
  const first = backgroundFile(
    'https://media/file.mp4',
    '/docs/ours/movie.part',
    { Referer: 'https://source', Cookie: 'session=private' },
    signal.signal,
    progress,
  );
  const cancelled = expect(first).rejects.toThrow('已暂停');
  await until(() => Boolean(task?.start.mock.calls.length));
  const nativeRequest = jest.mocked(createDownloadTask).mock.calls[0][0];
  expect(nativeRequest.headers).toMatchObject({ Cookie: 'session=private' });
  expect(JSON.stringify(nativeRequest.metadata)).not.toContain('session=private');
  task.progressHandler({ bytesDownloaded: 25, bytesTotal: 100 });
  expect(progress).toHaveBeenCalledWith(25, 100);
  signal.abort();
  await cancelled;
  expect(task.pause).toHaveBeenCalledTimes(1);
  const second = backgroundFile(
    'https://media/file.mp4',
    '/docs/ours/movie.part',
    { Referer: 'https://source', Cookie: 'session=private' },
    new AbortController().signal,
    progress,
  );
  await until(() => task.resume.mock.calls.length === 1);
  task.doneHandler({
    bytesDownloaded: 100,
    bytesTotal: 100,
    location: '/docs/ours/movie.part',
  });
  expect(await second).toBe(100);
  expect(createDownloadTask).toHaveBeenCalledTimes(1);
  expect(completeHandler).toHaveBeenCalledWith(task.id);
  await removeBackgroundFiles('/docs/ours');
  expect(foreign.stop).not.toHaveBeenCalled();
});

it.each([403, -1001])('preserves native error code %s without misclassifying network errors as HTTP', async code => {
  let task: any;
  jest.mocked(createDownloadTask).mockImplementation((options: any) => {
    task = native(options.id, options.metadata);
    return task;
  });
  const result = backgroundFile(
    `https://media/${code}.mp4`, `/docs/ours/${code}.part`, {},
    new AbortController().signal, jest.fn(),
  );
  const outcome = result.catch(error => error);
  await until(() => Boolean(task?.start.mock.calls.length));
  task.errorHandler({ error: 'fixture failure', errorCode: code });
  const error = await outcome;
  if (code === 403) expect(error).toBeInstanceOf(DownloadHttpError);
  else expect(error).not.toBeInstanceOf(DownloadHttpError);
  expect(error.message).toContain('fixture failure');
});
