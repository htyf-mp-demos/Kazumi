import jssdk from '@htyf-mp/js-sdk';
import { TurboModuleRegistry } from 'react-native';
import { saveLocalPhotoToAlbum } from '@/services/local-photo-album';

jest.mock('@htyf-mp/js-sdk', () => ({
  __esModule: true,
  default: { openPermissions: jest.fn(), saveImageToAlbum: jest.fn() },
}));

const uri = 'file:///cache/frame.png';

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('writes the local PNG through the host camera roll after authorization', async () => {
  const saveToCameraRoll = jest.fn().mockResolvedValue({ node: {} });
  const cameraRoll = { saveToCameraRoll, getConstants: () => ({}) };
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(cameraRoll);
  jest.mocked(jssdk.openPermissions).mockResolvedValue(true);

  await expect(saveLocalPhotoToAlbum(uri, () => true)).resolves.toBe(true);
  expect(jssdk.openPermissions).toHaveBeenCalledWith(
    expect.objectContaining({ title: '相册权限' }),
  );
  expect(saveToCameraRoll).toHaveBeenCalledWith(uri, { type: 'photo', album: '' });
  expect(jssdk.saveImageToAlbum).not.toHaveBeenCalled();
});

test.each([[false, true], [true, false]])(
  'does not save when authorization is denied or the owner changes (granted=%s, current=%s)',
  async (allowed, stillCurrent) => {
    let current = true;
    const saveToCameraRoll = jest.fn();
    const cameraRoll = { saveToCameraRoll, getConstants: () => ({}) };
    jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(cameraRoll);
    jest.mocked(jssdk.openPermissions).mockImplementation(async () => {
      current = stillCurrent;
      return allowed;
    });

    await expect(saveLocalPhotoToAlbum(uri, () => current)).resolves.toBe(false);
    expect(saveToCameraRoll).not.toHaveBeenCalled();
    expect(jssdk.saveImageToAlbum).not.toHaveBeenCalled();
  },
);
