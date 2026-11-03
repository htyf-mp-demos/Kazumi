import { DeviceEventEmitter, TurboModuleRegistry } from 'react-native';
import { addNativeNetworkListener, getNativeNetworkState } from '@/services/native-network';

afterEach(() => jest.restoreAllMocks());

it('reads the existing native network module without the host SDK', async () => {
  const native = { getCurrentState:jest.fn(async () => ({type:'wifi',isConnected:true})), addListener:jest.fn(), removeListeners:jest.fn() };
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(native as never);
  await expect(getNativeNetworkState()).resolves.toEqual({type:'wifi'});
  expect(native.getCurrentState).toHaveBeenCalledWith(null);
});

it('subscribes to native connectivity events and removes the subscription', () => {
  const native = { getCurrentState:jest.fn(), addListener:jest.fn(), removeListeners:jest.fn() };
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(native as never);
  const listener = jest.fn(), unsubscribe = addNativeNetworkListener(listener);
  DeviceEventEmitter.emit('netInfo.networkStatusDidChange',{type:'cellular',isConnected:true});
  DeviceEventEmitter.emit('netInfo.networkStatusDidChange',{type:'wifi',isConnected:false});
  expect(listener.mock.calls).toEqual([[{type:'cellular'}],[{type:'unknown'}]]);
  unsubscribe();
  DeviceEventEmitter.emit('netInfo.networkStatusDidChange',{type:'wifi',isConnected:true});
  expect(listener).toHaveBeenCalledTimes(2);
  expect(native.addListener).toHaveBeenCalledWith('netInfo.networkStatusDidChange');
  expect(native.removeListeners).toHaveBeenCalledWith(1);
});

it('keeps network state unknown when the native module is unavailable', async () => {
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(null);
  await expect(getNativeNetworkState()).resolves.toEqual({type:'unknown'});
  expect(() => addNativeNetworkListener(jest.fn())()).not.toThrow();
});
