import { NativeEventEmitter, NativeModules, TurboModuleRegistry, type TurboModule } from 'react-native';

type NativeVolumeModule = TurboModule & {
  getVolume():Promise<unknown>;
  setVolume(value:number, config:{type:'music';playSound:false;showUI:false}):void | Promise<void>;
  showNativeVolumeUI(config:{enabled:boolean}):void | Promise<void>;
  addListener(event:string):void;
  removeListeners(count:number):void;
};
const eventName = 'RNVMEventVolume';
const uiOwners = new Map<NativeVolumeModule, number>();
function nativeVolume():NativeVolumeModule | null {
  try {
    return TurboModuleRegistry.get<NativeVolumeModule>('VolumeManager') ??
      (NativeModules.VolumeManager as NativeVolumeModule | undefined) ?? null;
  } catch {
    return (NativeModules.VolumeManager as NativeVolumeModule | undefined) ?? null;
  }
}
function readVolume(value:unknown):number | undefined {
  if (!value || typeof value !== 'object' || !('volume' in value) || typeof value.volume !== 'number' ||
      !Number.isFinite(value.volume) || value.volume < 0 || value.volume > 1) return undefined;
  if ('type' in value && value.type != null && value.type !== 'music') return undefined;
  return value.volume;
}

/** Use the host's existing media-volume module without the host SDK. */
export async function getNativeVolume():Promise<number> {
  const native = nativeVolume();
  if (!native || typeof native.getVolume !== 'function') throw Error('当前环境不支持读取系统音量');
  const value = readVolume(await native.getVolume());
  if (value === undefined) throw Error('无法读取系统音量');
  return value;
}
export async function setNativeVolume(value:number):Promise<void> {
  if (!Number.isFinite(value) || value < 0 || value > 1) throw Error('音量值无效');
  const native = nativeVolume();
  if (!native || typeof native.setVolume !== 'function') throw Error('当前环境不支持调节系统音量');
  await native.setVolume(value, {type:'music',playSound:false,showUI:false});
}
export async function setNativeVolumeUI(enabled:boolean):Promise<void> {
  const native = nativeVolume();
  if (!native || typeof native.showNativeVolumeUI !== 'function') throw Error('当前环境不支持系统音量界面');
  await native.showNativeVolumeUI({enabled});
}
/** Keep iOS's system HUD hidden until the last overlapping player exits. */
export function retainNativeVolumeUI():() => void {
  const native = nativeVolume();
  if (!native || typeof native.showNativeVolumeUI !== 'function') return () => {};
  const owners = uiOwners.get(native) ?? 0;
  const apply = (enabled:boolean) => {
    try { void Promise.resolve(native.showNativeVolumeUI({enabled})).catch(() => undefined); } catch { /* unavailable */ }
  };
  if (!owners) apply(false);
  uiOwners.set(native, owners + 1);
  let released = false;
  return () => {
    if (released) return;
    released = true;
    const remaining = (uiOwners.get(native) ?? 1) - 1;
    if (remaining > 0) uiOwners.set(native, remaining);
    else {uiOwners.delete(native); apply(true);}
  };
}
export function addNativeVolumeListener(listener:(volume:number) => void):() => void {
  const native = nativeVolume();
  if (!native || typeof native.addListener !== 'function' || typeof native.removeListeners !== 'function') return () => {};
  try {
    const subscription = new NativeEventEmitter(native).addListener(eventName, event => {
      const volume = readVolume(event);
      if (volume !== undefined) listener(volume);
    });
    let removed = false;
    return () => {if (!removed) {removed = true; subscription.remove();}};
  } catch { return () => {}; }
}
