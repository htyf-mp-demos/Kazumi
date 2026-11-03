import { useEffect, useState } from 'react';
import { type ImageProps } from 'react-native';
import { CachedImage as Image } from '@/components/CachedImage';
/** 使用源 noface 资源处理失败图片，URL 变更时解除失败状态。 */
export function NetworkImage({
  uri,
  ...props
}: { uri: string } & Omit<ImageProps, 'source'>) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [uri]);
  return (
    <Image
      {...props}
      source={
        !uri || failed ? require('../../assets/images/noface.jpeg') : { uri }
      }
      onError={event => {
        setFailed(true);
        props.onError?.(event);
      }}
    />
  );
}
