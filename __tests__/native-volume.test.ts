import {DeviceEventEmitter, TurboModuleRegistry} from 'react-native';
import {addNativeVolumeListener, getNativeVolume, retainNativeVolumeUI, setNativeVolume, setNativeVolumeUI} from '@/services/native-volume';

afterEach(() => jest.restoreAllMocks());

it('reads and writes the host native media volume with the package defaults', async () => {
  const native = {getVolume:jest.fn(async () => ({volume:0.4})),setVolume:jest.fn(),showNativeVolumeUI:jest.fn(),addListener:jest.fn(),removeListeners:jest.fn()};
  jest.spyOn(TurboModuleRegistry,'get').mockReturnValue(native as never);
  await expect(getNativeVolume()).resolves.toBe(0.4);
  await setNativeVolume(0.7);
  expect(native.setVolume).toHaveBeenCalledWith(0.7,{type:'music',playSound:false,showUI:false});
  await setNativeVolumeUI(true);
  expect(native.showNativeVolumeUI).toHaveBeenCalledWith({enabled:true});
  await expect(setNativeVolume(Number.NaN)).rejects.toThrow();
  expect(native.setVolume).toHaveBeenCalledTimes(1);
});

it('restores the iOS system volume UI only after all overlapping players release it', () => {
  const native = {showNativeVolumeUI:jest.fn()};
  jest.spyOn(TurboModuleRegistry,'get').mockReturnValue(native as never);
  const first = retainNativeVolumeUI(), second = retainNativeVolumeUI();
  expect(native.showNativeVolumeUI.mock.calls).toEqual([[{enabled:false}]]);
  first(); first();
  expect(native.showNativeVolumeUI).toHaveBeenCalledTimes(1);
  second();
  expect(native.showNativeVolumeUI.mock.calls).toEqual([[{enabled:false}],[{enabled:true}]]);
});

it('only forwards valid media-volume events and removes the native subscription once', () => {
  const native = {getVolume:jest.fn(),setVolume:jest.fn(),addListener:jest.fn(),removeListeners:jest.fn()};
  jest.spyOn(TurboModuleRegistry,'get').mockReturnValue(native as never);
  const listener = jest.fn(), remove = addNativeVolumeListener(listener);
  DeviceEventEmitter.emit('RNVMEventVolume',{volume:0.3,type:'music'});
  DeviceEventEmitter.emit('RNVMEventVolume',{volume:0.8,type:'ring'});
  DeviceEventEmitter.emit('RNVMEventVolume',{volume:NaN});
  DeviceEventEmitter.emit('RNVMEventVolume',{volume:-1});
  expect(listener).toHaveBeenCalledTimes(1);
  expect(listener).toHaveBeenCalledWith(0.3);
  remove(); remove();
  DeviceEventEmitter.emit('RNVMEventVolume',{volume:0.2});
  expect(listener).toHaveBeenCalledTimes(1);
  expect(native.addListener).toHaveBeenCalledWith('RNVMEventVolume');
  expect(native.removeListeners).toHaveBeenCalledTimes(1);
});

it('reports an unavailable module and does not invent a volume', async () => {
  jest.spyOn(TurboModuleRegistry,'get').mockReturnValue(null);
  await expect(getNativeVolume()).rejects.toThrow(/音量/);
  await expect(setNativeVolume(0.5)).rejects.toThrow(/音量/);
  expect(() => addNativeVolumeListener(jest.fn())()).not.toThrow();
});
