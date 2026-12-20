import { Dimensions, NativeEventEmitter, NativeModules } from 'react-native';
type OrientationBridge = {
  lockToLandscapeLeft(): void | Promise<void>;
  lockToPortrait?(): void | Promise<void>;
  addListener?(event: string): void;
  removeListeners?(count: number): void;
  getDeviceOrientation?(callback: (direction: string) => void): void;
  unlockAllOrientations(): void | Promise<void>;
};

// The host already includes react-native-orientation-locker's native module.
// The separate local debug app may instead provide its older debug bridge.
function orientationBridge(): OrientationBridge | undefined {
  return (NativeModules.Orientation ?? NativeModules.KazumiDebugOrientation) as
    | OrientationBridge
    | undefined;
}

// DisplayModeService serializes fullscreen requests across video routes. A
// rejected bridge request must not prevent the following exit from running.
let pendingOrientation: Promise<void> = Promise.resolve();
let orientationIntent = 0;
let landscapeRequested = false;
let cancelPortraitWait: (() => void) | undefined;
let stopPortraitSensor: (() => void) | undefined;
function changeOrientationIntent() {
  orientationIntent++;
  cancelPortraitWait?.();
  stopPortraitSensor?.();
  stopPortraitSensor = undefined;
  return orientationIntent;
}
function enqueueOrientation(operation: () => Promise<void>): Promise<void> {
  const request = pendingOrientation.then(operation);
  pendingOrientation = request.then(
    () => undefined,
    () => undefined,
  );
  return request;
}

export function lockPlayerLandscape(): Promise<void> {
  landscapeRequested = true;
  changeOrientationIntent();
  const bridge = orientationBridge();
  return enqueueOrientation(async () => {
    if (!bridge?.lockToLandscapeLeft) throw Error('当前环境不支持横屏方向控制');
    await bridge.lockToLandscapeLeft();
  });
}

export function unlockPlayerOrientations(): Promise<void> {
  landscapeRequested = false;
  changeOrientationIntent();
  const bridge = orientationBridge();
  return enqueueOrientation(async () => {
    await bridge?.unlockAllOrientations();
  });
}

function releasePortraitWhenDeviceAllows(bridge: OrientationBridge, intent: number) {
  const { getDeviceOrientation, addListener, removeListeners } = bridge;
  if (!getDeviceOrientation || !addListener || !removeListeners)
    return bridge.unlockAllOrientations();

  let sensorReported = false;
  const emitter = new NativeEventEmitter({
    addListener: addListener.bind(bridge),
    removeListeners: removeListeners.bind(bridge),
  });
  const release = () => {
    if (intent !== orientationIntent || stopPortraitSensor !== stop) return;
    stopPortraitSensor = undefined;
    stop();
    void enqueueOrientation(async () => {
      if (intent === orientationIntent) await bridge.unlockAllOrientations();
    }).catch(() => undefined);
  };
  const subscription = emitter.addListener(
    'deviceOrientationDidChange',
    ({ deviceOrientation }: { deviceOrientation: string }) => {
      sensorReported = true;
      if (deviceOrientation === 'PORTRAIT') release();
    },
  );
  const stop = () => subscription.remove();
  stopPortraitSensor = stop;
  // The UI can already be portrait while the sensor still requests landscape.
  // Unlocking at that point rotates the host back before its capsule settles.
  getDeviceOrientation.call(bridge, direction => {
    if (!sensorReported && direction === 'PORTRAIT') release();
  });
}

/** Restore portrait on fullscreen exit, then allow normal device rotation.
 * The host's orientation API can return before its native layout has changed. */
export function restorePlayerPortrait(): Promise<void> {
  const needsFreshPortrait = landscapeRequested;
  landscapeRequested = false;
  const intent = changeOrientationIntent();
  const bridge = orientationBridge();
  return enqueueOrientation(async () => {
    if (intent !== orientationIntent) return;
    if (!bridge?.lockToPortrait) {
      await bridge?.unlockAllOrientations();
      throw Error('当前环境不支持恢复竖屏');
    }
    const isPortrait = (size: { width: number; height: number }) =>
      size.height >= size.width;
    let remove = () => {};
    let timer: ReturnType<typeof setTimeout> | undefined;
    let settleTimer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => {
      clearTimeout(settleTimer);
      if (timer) clearTimeout(timer);
      timer = undefined;
      const unsubscribe = remove;
      remove = () => {};
      unsubscribe();
    };
    let cancelWait = () => {};
    let confirmLock = () => {};
    const rotated = new Promise<boolean>(resolve => {
      let settled = false;
      const finish = (value: boolean) => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(value);
      };
      cancelWait = () => finish(false);
      cancelPortraitWait = cancelWait;
      let portrait = !needsFreshPortrait && isPortrait(Dimensions.get('window'));
      let lockCompleted = false;
      const scheduleConfirmation = () => {
        clearTimeout(settleTimer);
        if (!settled && lockCompleted && portrait) {
          settleTimer = setTimeout(() => finish(true), 80);
        }
      };
      confirmLock = () => {
        lockCompleted = true;
        scheduleConfirmation();
      };
      // A landscape request can still be in the native queue. Keep watching
      // until the portrait request completes and the viewport settles.
      const subscription = Dimensions.addEventListener('change', ({ window }) => {
        portrait = isPortrait(window);
        scheduleConfirmation();
      });
      remove = () => subscription.remove();
      timer = setTimeout(() => finish(false), 1200);
    });
    try {
      await bridge.lockToPortrait();
      confirmLock();
      if (await rotated && intent === orientationIntent)
        await releasePortraitWhenDeviceAllows(bridge, intent);
    } finally {
      if (cancelPortraitWait === cancelWait) cancelPortraitWait = undefined;
      cleanup();
    }
  });
}
