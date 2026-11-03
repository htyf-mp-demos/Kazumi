import * as FS from '@dr.pogodin/react-native-fs';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { cachedImage } from '@/services/image-cache';
import type { BangumiItem } from '@/types/bangumi';

export function coverFileName(title: string, id: number) {
  const safe = Array.from(title.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').trim())
    .slice(0, 60)
    .join('');
  return `${safe || '封面'}-${id}.png`;
}
export function coverUrl(item: BangumiItem) {
  return (
    ['large', 'common', 'medium', 'small', 'grid']
      .map(size => item.images[size]?.trim() ?? '')
      .find(Boolean) ?? ''
  );
}
/** Source _loadCoverPng: decode first frame and encode PNG, with no resize operation. */
export async function exportCoverPng(
  url: string,
  fileName: string,
): Promise<{ uri: string; release: () => Promise<void> }> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const cached = await Promise.race([
    cachedImage(url),
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('封面加载超时')), 30000);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
  const context = ImageManipulator.manipulate(cached);
  try {
    const image = await context.renderAsync();
    try {
      const output = await image.saveAsync({
        format: SaveFormat.PNG,
        compress: 1,
      });
      const root = `${FS.CachesDirectoryPath ?? FS.DocumentDirectoryPath}/kazumi-htyfappfdee60c7512d0b292a63f252e8e64f16/cover-export`;
      const directory = `${root}/${Date.now()}-${Math.random().toString(36).slice(2)}`;
      await FS.mkdir(directory, { NSURLIsExcludedFromBackupKey: true });
      const path = `${directory}/${fileName}`;
      try {
        await FS.moveFile(output.uri.replace(/^file:\/\//, ''), path);
        return { uri: `file://${path}`, release: () => FS.unlink(directory) };
      } catch (error) {
        await FS.unlink(directory).catch(() => undefined);
        throw error;
      }
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}
