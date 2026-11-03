import { Platform } from 'react-native';
import {
  launchSourceExternalPlayback,
  SourceExternalPlatformError,
  type SourceExternalInvoke,
} from './source-external-playback';
import { sourceExternalVideo } from './source-external-video';
import { base64 } from '@/utils/base64';
import { sourceDavWellFormed } from '@/utils/source-webdav-auth';
import { showSourceMessage } from './source-toast';
/** Version-pinned Android viewer4.0.1 decodes its non-file/content argument as
 * Base64 UTF8 before ACTION_VIEW/setDataAndType. Use its public opaque-data
 * parameter,not a fabricated Intent URL or a native method. This creates no
 * filesystem bookmark and grants no persistent document permission.
 * TODO(htyf-native): actual OS receiver/URI grants and all remote/local/invalid
 * URI behavior need acceptance; see docs/htyf-migration-gaps.md. */
export function sourceExternalAndroidUri(url: string) {
  return base64(sourceDavWellFormed(url));
}
export const invokeSourceExternalNative: SourceExternalInvoke = async (
  method,
  args,
) => {
  try {
    if (method === 'openWithMime' && Platform.OS === 'android') {
      const { viewDocument } =
        require('@react-native-documents/viewer') as typeof import('@react-native-documents/viewer');
      return await viewDocument({
        bookmark: sourceExternalAndroidUri(args.url),
        mimeType: args.mimeType,
      });
    }
    if (method === 'openWithReferer' && Platform.OS === 'ios')
      return await sourceExternalVideo.open(args.url, args.referer);
    throw new Error(
      'Current host has no matching external-player platform port',
    );
  } catch (error) {
    throw new SourceExternalPlatformError(
      error instanceof Error ? error.message : String(error),
    );
  }
};
export async function openSourceExternalPlayback(
  videoUrl: string,
  referer: string,
) {
  await launchSourceExternalPlayback({
    os: Platform.OS,
    videoUrl: () => videoUrl,
    referer: () => referer,
    invoke: invokeSourceExternalNative,
    toast: showSourceMessage,
  });
}
