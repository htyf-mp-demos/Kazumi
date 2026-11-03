import { forwardRef, useEffect, useState, useRef } from 'react';
import { Image, View, type ImageProps } from 'react-native';
import {
  cachedImage,
  cachedImageDataUri,
  useImageCacheRevision,
} from '@/services/image-cache';
/** 图片采用应用专属文件缓存；清理后重新加载，不调用宿主级全局 clearDiskCache。 */
export const CachedImage = forwardRef<Image, ImageProps>(function CachedImage(
  { source, ...props },
  ref,
) {
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  const revision = useImageCacheRevision(s => s.revision);
  const remote =
    source &&
    typeof source === 'object' &&
    !Array.isArray(source) &&
    typeof source.uri === 'string' &&
    /^https?:\/\//i.test(source.uri)
      ? source
      : undefined;
  const uri = remote?.uri ?? '';
  const headerKey = JSON.stringify(remote?.headers ?? {});
  const [resolved, setResolved] = useState<{
    uri: string;
    revision: number;
    path: string;
  } | null>(null);
  useEffect(() => {
    let live = true;
    if (uri)
      void cachedImage(uri, JSON.parse(headerKey))
        .then(path => {
          if (live) setResolved({ uri, revision, path });
        })
        .catch(() => {
          if (live) setResolved({ uri, revision, path: uri });
        });
    return () => {
      live = false;
    };
  }, [uri, headerKey, revision]);
  const ready = resolved?.uri === uri && resolved.revision === revision;
  // RN 对空 source 会尝试打开宿主 bundle 路径并报错；等待缓存后再挂载 Image。
  if (remote && !ready)
    return (
      <View style={props.style} accessibilityLabel={props.accessibilityLabel} />
    );
  return (
    <Image
      ref={ref}
      {...props}
      onError={event => {
        if (remote && resolved?.path.startsWith('file://')) {
          const snapshot = resolved;
          void cachedImageDataUri(snapshot.path)
            .then(path => {
              if (active.current)
                setResolved(current =>
                  current === snapshot ? { ...snapshot, path } : current,
                );
            })
            .catch(() => props.onError?.(event));
          return;
        }
        props.onError?.(event);
      }}
      source={
        remote
          ? ready
            ? { ...remote, uri: resolved.path }
            : undefined
          : source
      }
    />
  );
});
