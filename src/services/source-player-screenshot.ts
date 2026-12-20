/** Original mobile _saveScreenshotToGallery sequencing. The URI decoder and
 * album bridge replace native PNG bytes/SaverGallery; never pause the player,
 * fake a frame, or report a successful save without the actual bridge result. */
export async function saveSourcePlayerScreenshot(ports: {
  isCurrent: () => boolean;
  feedback: () => void;
  capture: () => Promise<string | null>;
  release?: (uri: string) => Promise<void>;
  save: (uri: string) => Promise<{ isSuccess: boolean; errorMessage?: string }>;
  toast: (message: string) => void;
}) {
  if (!ports.isCurrent()) return;
  ports.feedback();
  let image: string | null = null;
  try {
    image = await ports.capture();
    if (!ports.isCurrent()) return;
    if (!image) {
      ports.toast('截图失败：未获取到图像');
      return;
    }
    const result = await ports.save(image);
    if (ports.isCurrent() && !result.isSuccess)
      ports.toast(`截图保存失败：${result.errorMessage ?? 'null'}`);
  } catch (error) {
    if (ports.isCurrent()) ports.toast(`截图失败：${String(error)}`);
  } finally {
    if (image) await ports.release?.(image);
  }
}
