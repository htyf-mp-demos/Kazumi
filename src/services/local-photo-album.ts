import jssdk from '@htyf-mp/js-sdk';
import { Platform, TurboModuleRegistry, type TurboModule } from 'react-native';

interface NativeCameraRoll extends TurboModule {
  saveToCameraRoll(uri: string, options: { type: 'photo'; album: string }): Promise<unknown>;
}

export async function saveLocalPhotoToAlbum(
  uri: string,
  isCurrent: () => boolean,
): Promise<boolean> {
  if (!isCurrent()) return false;

  // The host's SDK downloader cannot read file: URLs. Use the same native
  // album module and permission prompt the host uses for downloaded images.
  const cameraRoll = TurboModuleRegistry.get<NativeCameraRoll>('RNCCameraRoll');
  if (!cameraRoll?.saveToCameraRoll) return jssdk.saveImageToAlbum(uri);

  const permission =
    Platform.OS === 'ios'
      ? 'ios.permission.PHOTO_LIBRARY'
      : Number(Platform.Version) >= 33
        ? 'android.permission.READ_MEDIA_IMAGES'
        : 'android.permission.READ_EXTERNAL_STORAGE';
  const allowed = await jssdk.openPermissions({
    title: '相册权限',
    content: '请授权访问相册，以便保存图片',
    PERMISSIONS: [permission],
  });
  if (!allowed || !isCurrent()) return false;

  await cameraRoll.saveToCameraRoll(uri, { type: 'photo', album: '' });
  return true;
}
