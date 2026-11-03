import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { CachedImage } from '@/components/CachedImage';
import { colors, useThemeColors } from '@/theme/colors';

/** Canonical BangumiAvatar / NetworkImgLayer placeholders and 120ms fade. */
export function SourceNetworkImage({
  uri,
  width,
  height = width,
  avatar = false,
  fit = 'cover',
  borderRadius,
}: {
  uri: string;
  width: number;
  height?: number;
  avatar?: boolean;
  fit?: 'cover' | 'contain';
  borderRadius?: number;
}) {
  useThemeColors();
  const [failed, setFailed] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    opacity.stopAnimation();
    opacity.setValue(0);
    setFailed(false);
    return () => opacity.stopAnimation();
  }, [uri, opacity]);
  return (
    <View
      style={{
        width,
        height,
        borderRadius: borderRadius ?? (avatar ? width / 2 : 12),
        overflow: 'hidden',
        backgroundColor: avatar
          ? colors.primarySoft
          : colors.inverseOnSurface + '66',
      }}
    >
      <Animated.Image
        source={
          avatar
            ? require('../../assets/images/noface.jpeg')
            : require('../../assets/images/loading.png')
        }
        resizeMode={avatar ? 'cover' : 'contain'}
        style={[
          StyleSheet.absoluteFill,
          {
            // RN Image prepends the asset's intrinsic dimensions. Insets alone
            // keep loading.png at200×200, clipping its centered TV outside a
            //60×84 history cover; Flutter Image.asset sizes the whole bitmap.
            width,
            height,
            opacity: opacity.interpolate({
              inputRange: [0, 1],
              outputRange: [1, 0],
            }),
          },
        ]}
      />
      {uri && !failed ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
          <CachedImage
            source={{ uri }}
            resizeMode={fit}
            style={{ width, height }}
            onLoad={() =>
              Animated.timing(opacity, {
                toValue: 1,
                duration: 120,
                useNativeDriver: true,
              }).start()
            }
            onError={() => {
              opacity.stopAnimation();
              opacity.setValue(0);
              setFailed(true);
            }}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}
