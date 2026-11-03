import React from 'react';
import Renderer from 'react-test-renderer';
import * as Brightness from 'expo-brightness';
import * as volume from '@/services/native-volume';
import { usePlayerAdjustments } from '@/services/player-adjustments';

afterEach(() => jest.restoreAllMocks());

it('restores brightness after an in-flight native write, without leaking subscriptions', async () => {
  let adjustments!: ReturnType<typeof usePlayerAdjustments>;
  let release!: () => void;
  const order: number[] = [],
    off = jest.fn();
  const releaseUI = jest.fn();
  const retainUI = jest.spyOn(volume, 'retainNativeVolumeUI').mockReturnValue(releaseUI);
  jest.spyOn(volume, 'addNativeVolumeListener').mockReturnValue(off);
  jest.spyOn(Brightness, 'getBrightnessAsync').mockResolvedValue(0.4);
  jest
    .spyOn(Brightness, 'setBrightnessAsync')
    .mockImplementation(async value => {
      order.push(value);
      if (value === 0.8)
        await new Promise<void>(resolve => {
          release = resolve;
        });
    });
  function Probe() {
    adjustments = usePlayerAdjustments(jest.fn());
    return null;
  }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  expect(adjustments.brightness).toBe(0.4);
  await Renderer.act(async () => {
    adjustments.changeBrightness(0.8);
  });
  expect(order).toEqual([0.8]);
  await Renderer.act(async () => tree.unmount());
  expect(order).toEqual([0.8]);
  await Renderer.act(async () => {
    release();
  });
  expect(order).toEqual([0.8, 0.4]);
  expect(off).toHaveBeenCalledTimes(1);
  expect(retainUI).toHaveBeenCalledTimes(1);
  expect(releaseUI).toHaveBeenCalledTimes(1);
});

it('keeps external hardware volume changes when initial volume lookup resolves late', async () => {
  let resolve!: (value: number) => void;
  let listener!: Parameters<typeof volume.addNativeVolumeListener>[0];
  jest.spyOn(volume, 'getNativeVolume').mockImplementation(
    () =>
      new Promise(done => {
        resolve = done;
      }),
  );
  jest.spyOn(volume, 'addNativeVolumeListener').mockImplementation(callback => {
    listener = callback;
    return () => {};
  });
  let adjustments!: ReturnType<typeof usePlayerAdjustments>;
  function Probe() {
    adjustments = usePlayerAdjustments(jest.fn());
    return null;
  }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {
    tree = Renderer.create(<Probe />);
  });
  await Renderer.act(async () => {
    listener(0.3);
  });
  await Renderer.act(async () => {
    resolve(1);
  });
  expect(adjustments.volume).toBe(0.3);
  await Renderer.act(async () => tree.unmount());
});

it('writes player volume using the native adapter and reports a write failure', async () => {
  jest.spyOn(volume, 'getNativeVolume').mockResolvedValue(0.4);
  jest.spyOn(volume, 'addNativeVolumeListener').mockReturnValue(() => {});
  const set = jest.spyOn(volume, 'setNativeVolume').mockResolvedValueOnce().mockRejectedValueOnce(Error('unavailable'));
  const failure = jest.fn();
  let adjustments!: ReturnType<typeof usePlayerAdjustments>;
  function Probe() { adjustments = usePlayerAdjustments(failure); return null; }
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {tree = Renderer.create(<Probe />);});
  await Renderer.act(async () => {adjustments.changeVolume(0.7);});
  expect(adjustments.volume).toBe(0.7);
  expect(set).toHaveBeenCalledWith(0.7);
  await Renderer.act(async () => {adjustments.changeVolume(0.2);});
  expect(failure).toHaveBeenCalledWith('此设备暂时无法调节系统音量');
  await Renderer.act(async () => tree.unmount());
});

it('ignores hardware events during a volume gesture and resumes listening after release', async () => {
  jest.spyOn(volume, 'getNativeVolume').mockResolvedValue(0.5);
  jest.spyOn(volume, 'setNativeVolume').mockResolvedValue();
  let listener!: Parameters<typeof volume.addNativeVolumeListener>[0];
  jest.spyOn(volume, 'addNativeVolumeListener').mockImplementation(callback => {listener = callback; return () => {};});
  let adjustments!: ReturnType<typeof usePlayerAdjustments>;
  function Probe() {adjustments = usePlayerAdjustments(jest.fn()); return null;}
  let tree!: Renderer.ReactTestRenderer;
  await Renderer.act(async () => {tree = Renderer.create(<Probe />);});
  await Renderer.act(async () => {
    adjustments.volumeGesture.begin();
    adjustments.volumeGesture.setDuringGesture(60);
    listener(0.2);
  });
  expect(adjustments.volumePercent).toBe(60);
  await Renderer.act(async () => {await adjustments.volumeGesture.finish(); listener(0.3);});
  expect(adjustments.volumePercent).toBe(30);
  await Renderer.act(async () => {adjustments.volumeGesture.begin(); adjustments.volumeGesture.cancelPendingSync(); listener(0.4);});
  expect(adjustments.volumePercent).toBe(40);
  await Renderer.act(async () => tree.unmount());
});
