import { NativeEventEmitter, NativeModules, TurboModuleRegistry, type TurboModule } from 'react-native';

export type NetworkObservation = {
  type: string;
  isConnected?: boolean | null;
  isInternetReachable?: boolean | null;
};
type NativeNetworkModule = TurboModule & {
  getCurrentState(requestedInterface: string | null): Promise<unknown>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
};
const eventName = 'netInfo.networkStatusDidChange';

function nativeNetwork(): NativeNetworkModule | null {
  try {
    return TurboModuleRegistry.get<NativeNetworkModule>('RNCNetInfo') ??
      (NativeModules.RNCNetInfo as NativeNetworkModule | undefined) ?? null;
  } catch {
    return (NativeModules.RNCNetInfo as NativeNetworkModule | undefined) ?? null;
  }
}
function observation(value: unknown): NetworkObservation {
  if (!value || typeof value !== 'object') return { type:'unknown' };
  const state = value as Record<string, unknown>;
  if (state.isConnected === false || typeof state.type !== 'string') return { type:'unknown' };
  return { type:state.type };
}

/** Uses the host's existing RNCNetInfo module. Standalone builds without it
 * retain the caller's last known policy rather than failing to start. */
export async function getNativeNetworkState(): Promise<NetworkObservation> {
  const native = nativeNetwork();
  if (!native || typeof native.getCurrentState !== 'function') return { type:'unknown' };
  return observation(await native.getCurrentState(null));
}
export function addNativeNetworkListener(listener: (state: NetworkObservation) => void): () => void {
  const native = nativeNetwork();
  if (!native || typeof native.addListener !== 'function' || typeof native.removeListeners !== 'function') return () => {};
  try {
    const subscription = new NativeEventEmitter(native).addListener(eventName, value => listener(observation(value)));
    return () => subscription.remove();
  } catch { return () => {}; }
}
