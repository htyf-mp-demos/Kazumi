import { log } from '@/services/logger';
export type SourceExternalMethod =
  | 'openWithMime'
  | 'openWithReferer'
  | 'openWithDesktopPlayer';
export type SourceExternalInvoke = (
  method: SourceExternalMethod,
  args: Record<string, string>,
) => Promise<unknown>;
/** Platform-channel rejection boundary. Other programming errors still propagate,
 * matching the original wrapper's PlatformException-only catch. */
export class SourceExternalPlatformError extends Error {}
export async function launchSourceExternalPlayback(ports: {
  os: string;
  videoUrl: () => string;
  referer: () => string;
  invoke: SourceExternalInvoke;
  toast: (message: string) => void;
}) {
  const url = ports.videoUrl(),
    referer = ports.referer();
  const attempt = async (
    method: SourceExternalMethod,
    args: Record<string, string>,
  ) => {
    try {
      await ports.invoke(method, args);
      return true;
    } catch (error) {
      if (!(error instanceof SourceExternalPlatformError)) throw error;
      log(`ExternalPlayer: failed ${method}: ${error.message}`, 'error');
      return false;
    }
  };
  const feedback = (success: boolean) =>
    ports.toast(success ? '尝试唤起外部播放器' : '唤起外部播放器失败');
  if ((ports.os === 'android' || ports.os === 'windows') && referer === '')
    feedback(await attempt('openWithMime', { url, mimeType: 'video/mp4' }));
  else if (ports.os === 'ios' || ports.os === 'macos')
    feedback(await attempt('openWithReferer', { url, referer }));
  else if (ports.os === 'linux' && referer === '') {
    let result: unknown;
    try {
      result = await ports.invoke('openWithDesktopPlayer', { url });
    } catch (error) {
      if (!(error instanceof SourceExternalPlatformError)) throw error;
      log(`ExternalPlayer: failed Linux chooser: ${error.message}`, 'error');
      result = 'failed';
    }
    if (result === 'launched') ports.toast('尝试唤起外部播放器');
    else if (result === 'unavailable') ports.toast('系统应用选择器不可用');
    else if (result !== 'cancelled') ports.toast('唤起外部播放器失败');
  } else ports.toast(referer === '' ? '暂不支持该设备' : '暂不支持该规则');
}
