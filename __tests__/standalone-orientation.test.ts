import { DeviceEventEmitter, Dimensions, NativeModules } from 'react-native';
import jssdk from '@htyf-mp/js-sdk';
import {
  lockPlayerLandscape,
  unlockPlayerOrientations,
  restorePlayerPortrait,
} from '@/services/player-orientation';

afterEach(() => {
  delete NativeModules.KazumiDebugOrientation;
  delete NativeModules.Orientation;
  jest.restoreAllMocks();
});

it('requests portrait on fullscreen exit and releases the lock only after portrait layout arrives', async () => {
  let notify!: (event: { window: { width: number; height: number } }) => void;
  jest
    .spyOn(Dimensions, 'get')
    .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
  const remove = jest.fn();
  jest
    .spyOn(Dimensions, 'addEventListener')
    .mockImplementation((_event, callback) => {
      notify = callback as typeof notify;
      return { remove } as unknown as ReturnType<
        typeof Dimensions.addEventListener
      >;
    });
  const portrait = jest.fn();
  const unlock = jest.fn();
  NativeModules.Orientation = {
    lockToPortrait: portrait,
    unlockAllOrientations: unlock,
  };
  const exiting = restorePlayerPortrait();
  await Promise.resolve();
  await Promise.resolve();
  expect(portrait).toHaveBeenCalledTimes(1);
  expect(unlock).not.toHaveBeenCalled();
  notify({ window: { width: 390, height: 844 } });
  await exiting;
  expect(unlock).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledTimes(1);
});

it('does not release portrait using a stale portrait layout while a fullscreen rotation is still arriving', async () => {
  let notify!: (event: { window: { width: number; height: number } }) => void;
  jest.spyOn(Dimensions, 'get')
    .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
  jest.spyOn(Dimensions, 'addEventListener').mockImplementation((_event, callback) => {
    notify = callback as typeof notify;
    return { remove: jest.fn() } as unknown as ReturnType<typeof Dimensions.addEventListener>;
  });
  const bridge = { lockToLandscapeLeft: jest.fn(), lockToPortrait: jest.fn(), unlockAllOrientations: jest.fn() };
  NativeModules.Orientation = bridge;
  await lockPlayerLandscape();
  const exit = restorePlayerPortrait();
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  expect(bridge.lockToPortrait).toHaveBeenCalledTimes(1);
  expect(bridge.unlockAllOrientations).not.toHaveBeenCalled();
  notify({ window: { width: 844, height: 390 } });
  notify({ window: { width: 390, height: 844 } });
  await exit;
  expect(bridge.unlockAllOrientations).toHaveBeenCalledTimes(1);
});

it('does not hold a new fullscreen request behind a pending portrait restoration', async () => {
  jest.useFakeTimers();
  try {
    jest.spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    const remove = jest.fn();
    jest.spyOn(Dimensions, 'addEventListener')
      .mockReturnValue({ remove } as unknown as ReturnType<typeof Dimensions.addEventListener>);
    const bridge = { lockToLandscapeLeft: jest.fn(), lockToPortrait: jest.fn(), unlockAllOrientations: jest.fn() };
    NativeModules.Orientation = bridge;
    await lockPlayerLandscape();
    const exit = restorePlayerPortrait();
    await Promise.resolve(); await Promise.resolve();
    const reenter = lockPlayerLandscape();
    await Promise.all([exit, reenter]);
    expect(bridge.lockToLandscapeLeft).toHaveBeenCalledTimes(2);
    expect(bridge.unlockAllOrientations).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});

it('keeps the portrait request if the native layout never confirms a new portrait state', async () => {
  jest.useFakeTimers();
  try {
    jest.spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    const remove = jest.fn();
    jest.spyOn(Dimensions, 'addEventListener')
      .mockReturnValue({ remove } as unknown as ReturnType<typeof Dimensions.addEventListener>);
    const bridge = { lockToLandscapeLeft: jest.fn(), lockToPortrait: jest.fn(), unlockAllOrientations: jest.fn() };
    NativeModules.Orientation = bridge;
    await lockPlayerLandscape();
    const exit = restorePlayerPortrait();
    await Promise.resolve(); await Promise.resolve();
    jest.advanceTimersByTime(1200);
    await exit;
    expect(bridge.unlockAllOrientations).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
    await unlockPlayerOrientations();
    expect(bridge.unlockAllOrientations).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});

it('allows player cleanup to release an outstanding portrait wait immediately', async () => {
  jest.useFakeTimers();
  try {
    jest.spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
    const remove = jest.fn();
    jest.spyOn(Dimensions, 'addEventListener')
      .mockReturnValue({ remove } as unknown as ReturnType<typeof Dimensions.addEventListener>);
    const bridge = { lockToLandscapeLeft: jest.fn(), lockToPortrait: jest.fn(), unlockAllOrientations: jest.fn() };
    NativeModules.Orientation = bridge;
    await lockPlayerLandscape();
    const exit = restorePlayerPortrait();
    await Promise.resolve(); await Promise.resolve();
    const cleanup = unlockPlayerOrientations();
    await Promise.all([exit, cleanup]);
    expect(remove).toHaveBeenCalledTimes(1);
    expect(bridge.unlockAllOrientations).toHaveBeenCalledTimes(1);
  } finally { jest.useRealTimers(); }
});

it('skips a stale queued exit when fullscreen is re-entered before it begins', async () => {
  const bridge = { lockToLandscapeLeft: jest.fn(), lockToPortrait: jest.fn(), unlockAllOrientations: jest.fn() };
  NativeModules.Orientation = bridge;
  const entering = lockPlayerLandscape();
  const exit = restorePlayerPortrait();
  const reenter = lockPlayerLandscape();
  await Promise.all([entering, exit, reenter]);
  expect(bridge.lockToLandscapeLeft).toHaveBeenCalledTimes(2);
  expect(bridge.lockToPortrait).not.toHaveBeenCalled();
  expect(bridge.unlockAllOrientations).not.toHaveBeenCalled();
  await unlockPlayerOrientations();
});

it('does not cancel the portrait request if native rotation has not arrived before the timeout', async () => {
  jest.useFakeTimers();
  try {
    jest
      .spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 844, height: 390, scale: 1, fontScale: 1 });
    const remove = jest.fn();
    jest
      .spyOn(Dimensions, 'addEventListener')
      .mockReturnValue({ remove } as unknown as ReturnType<
        typeof Dimensions.addEventListener
      >);
    const portrait = jest.fn();
    const unlock = jest.fn();
    NativeModules.Orientation = {
      lockToPortrait: portrait,
      unlockAllOrientations: unlock,
    };
    const exiting = restorePlayerPortrait();
    await Promise.resolve();
    await Promise.resolve();
    jest.advanceTimersByTime(1200);
    await exiting;
    expect(portrait).toHaveBeenCalledTimes(1);
    expect(unlock).not.toHaveBeenCalled();
    expect(remove).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it('uses the standalone native orientation bridge when present', async () => {
  const bridge = {
    lockToLandscapeLeft: jest.fn(async () => undefined),
    unlockAllOrientations: jest.fn(async () => undefined),
  };
  NativeModules.KazumiDebugOrientation = bridge;
  const sdkLock = jest.spyOn(jssdk, 'lockToLandscapeLeft');
  const sdkUnlock = jest.spyOn(jssdk, 'unlockAllOrientations');
  await lockPlayerLandscape();
  await unlockPlayerOrientations();
  expect(bridge.lockToLandscapeLeft).toHaveBeenCalledTimes(1);
  expect(bridge.unlockAllOrientations).toHaveBeenCalledTimes(1);
  expect(sdkLock).not.toHaveBeenCalled();
  expect(sdkUnlock).not.toHaveBeenCalled();
});

it('reports when the standalone bridge cannot restore portrait after releasing landscape', async () => {
  const bridge = {
    lockToLandscapeLeft: jest.fn(),
    unlockAllOrientations: jest.fn(),
  };
  NativeModules.KazumiDebugOrientation = bridge;
  await expect(restorePlayerPortrait()).rejects.toThrow(
    '当前环境不支持恢复竖屏',
  );
  expect(bridge.unlockAllOrientations).toHaveBeenCalledTimes(1);
});

it('uses the existing native orientation module without the host SDK', async () => {
  const nativeLock = jest.fn();
  const nativeUnlock = jest.fn();
  NativeModules.Orientation = {
    lockToLandscapeLeft: nativeLock,
    unlockAllOrientations: nativeUnlock,
  };
  const sdkLock = jest.spyOn(jssdk, 'lockToLandscapeLeft');
  const sdkUnlock = jest.spyOn(jssdk, 'unlockAllOrientations');
  await lockPlayerLandscape();
  await unlockPlayerOrientations();
  expect(nativeLock).toHaveBeenCalledTimes(1);
  expect(nativeUnlock).toHaveBeenCalledTimes(1);
  expect(sdkLock).not.toHaveBeenCalled();
  expect(sdkUnlock).not.toHaveBeenCalled();
});

it.each(['standalone', 'htyf'] as const)(
  'waits for an in-flight %s landscape request before restoring orientations',
  async mode => {
    let finishLock!: () => void;
    const events: string[] = [];
    const lock = jest.fn(() => {
      events.push('lock started');
      return new Promise<void>(resolve => {
        finishLock = () => {
          events.push('lock completed');
          resolve();
        };
      });
    });
    const unlock = jest.fn(async () => {
      events.push('unlock completed');
    });
    if (mode === 'standalone') {
      NativeModules.KazumiDebugOrientation = {
        lockToLandscapeLeft: lock,
        unlockAllOrientations: unlock,
      };
    } else {
      NativeModules.Orientation = {
        lockToLandscapeLeft: lock,
        unlockAllOrientations: unlock,
      };
    }
    const entering = lockPlayerLandscape();
    // Let the initial request start before the user exits fullscreen.
    await Promise.resolve();
    const exiting = unlockPlayerOrientations();
    await Promise.resolve();
    expect(unlock).not.toHaveBeenCalled();
    finishLock();
    await Promise.all([entering, exiting]);
    expect(events).toEqual([
      'lock started',
      'lock completed',
      'unlock completed',
    ]);
  },
);

it('continues processing direction changes after a bridge failure', async () => {
  const failure = new Error('orientation failed');
  const unlock = jest.fn(async () => undefined);
  NativeModules.KazumiDebugOrientation = {
    lockToLandscapeLeft: jest.fn(async () => {
      throw failure;
    }),
    unlockAllOrientations: unlock,
  };
  const entering = lockPlayerLandscape();
  const exiting = unlockPlayerOrientations();
  await expect(entering).rejects.toBe(failure);
  await expect(exiting).resolves.toBeUndefined();
  expect(unlock).toHaveBeenCalledTimes(1);
});

it('keeps watching for portrait while the native lock request is in flight', async () => {
  jest.useFakeTimers();
  try {
    const landscape = { width: 844, height: 390, scale: 1, fontScale: 1 };
    const portrait = { ...landscape, width: 390, height: 844 };
    jest.spyOn(Dimensions, 'get').mockReturnValue(landscape);
    let resize!: (event: { window: typeof portrait; screen: typeof portrait }) => void;
    const subscribe = Dimensions.addEventListener.bind(Dimensions);
    jest.spyOn(Dimensions, 'addEventListener').mockImplementation((type, listener) => {
      resize = listener;
      return subscribe(type, listener);
    });
    let completeLock!: () => void;
    const bridge = {
      lockToPortrait: jest.fn(() => new Promise<void>(resolve => { completeLock = resolve; })),
      unlockAllOrientations: jest.fn(),
    };
    NativeModules.Orientation = bridge;
    const exit = restorePlayerPortrait();
    await jest.advanceTimersByTimeAsync(0);
    resize({ window: portrait, screen: portrait });
    await jest.advanceTimersByTimeAsync(100);
    resize({ window: landscape, screen: landscape });
    completeLock();
    await jest.advanceTimersByTimeAsync(100);
    expect(bridge.unlockAllOrientations).not.toHaveBeenCalled();
    resize({ window: portrait, screen: portrait });
    await jest.advanceTimersByTimeAsync(100);
    await exit;
    expect(bridge.unlockAllOrientations).toHaveBeenCalledTimes(1);
  } finally {
    jest.useRealTimers();
  }
});

it('keeps the fullscreen exit in portrait until the device itself turns upright', async () => {
  jest.useFakeTimers();
  try {
    jest.spyOn(Dimensions, 'get')
      .mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    const bridge = {
      lockToPortrait: jest.fn(),
      addListener: jest.fn(),
      removeListeners: jest.fn(),
      unlockAllOrientations: jest.fn(),
      getDeviceOrientation: (callback: (direction: string) => void) =>
        callback('LANDSCAPE-LEFT'),
    };
    NativeModules.Orientation = bridge;
    const exiting = restorePlayerPortrait();
    await jest.advanceTimersByTimeAsync(100);
    await exiting;
    expect(bridge.unlockAllOrientations).not.toHaveBeenCalled();

    DeviceEventEmitter.emit('deviceOrientationDidChange', { deviceOrientation: 'PORTRAIT' });
    await jest.advanceTimersByTimeAsync(0);
    expect(bridge.removeListeners).toHaveBeenCalledTimes(1);
    expect(bridge.unlockAllOrientations).toHaveBeenCalledTimes(1);
  } finally {
    await unlockPlayerOrientations();
    jest.useRealTimers();
  }
});
