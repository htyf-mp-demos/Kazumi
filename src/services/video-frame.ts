import { createVideoPlayer } from 'expo-video';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

/**
 * 从媒体源解码真实视频帧并导出 PNG，时间为秒；不截取播放器 View（原生视频层会空白）。
 * 独立播放器始终暂停，沿用媒体请求头；无论成功失败都释放原生解码与图像对象。
 * DRM 或设备不支持的流格式会抛错，由播放页显示失败，不生成替代画面。
 */
export async function captureVideoFrame(
  uri: string,
  seconds: number,
  headers?: Record<string, string>,
): Promise<string> {
  if (!uri) {
    throw new Error('暂无可截图的视频');
  }
  const player = createVideoPlayer(null);
  player.muted = true;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const work = (async () => {
      await player.replaceAsync({ uri, headers });
      player.pause();
      const frames = await player.generateThumbnailsAsync(
        Math.max(0, seconds),
        { maxWidth: 1920 },
      );
      try {
        const frame = frames[0];
        if (!frame) throw new Error('此视频暂不支持帧导出');
        const context = ImageManipulator.manipulate(frame);
        try {
          const image = await context.renderAsync();
          try {
            const file = await image.saveAsync({
              format: SaveFormat.PNG,
              compress: 1,
            });
            if (!file.uri) throw new Error('视频帧导出失败');
            return file.uri;
          } finally {
            image.release();
          }
        } finally {
          context.release();
        }
      } finally {
        frames.forEach(item => item.release());
      }
    })();
    return await Promise.race([
      work,
      new Promise<never>((_resolve, reject) => {
        timeout = setTimeout(
          () => reject(new Error('视频帧导出超时，请重试或使用系统截图')),
          20000,
        );
      }),
    ]);
  } finally {
    if (timeout) {
      clearTimeout(timeout);
    }
    player.release();
  }
}
