import { View } from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { CachedImage } from '@/components/CachedImage';
import { colors, useThemeColors } from '@/theme/colors';
/** Source 0.4-opacity blurred cover, 80% mask stop and 48pt bottom feather. */
export function InfoHeaderBackdrop({
  uri,
  height,
  offset,
}: {
  uri: string;
  height: number;
  offset: number;
}) {
  useThemeColors();
  const fade = Math.max(0, Math.min(1, (308 - offset) / 56));
  if (!uri || !fade) return null;
  return (
    <View
      pointerEvents="none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: 0,
        height: Math.max(0, height - offset),
        overflow: 'hidden',
        opacity: fade,
      }}
    >
      <View style={{ height, transform: [{ translateY: -offset }] }}>
        <MaskedView
          style={{ height, width: '100%' }}
          maskElement={
            <Svg width="100%" height="100%">
              <Defs>
                <LinearGradient id="infoCoverFade" x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0" stopColor="#fff" />
                  <Stop offset=".8" stopColor="#fff" />
                  <Stop offset="1" stopColor="#fff" stopOpacity={0} />
                </LinearGradient>
              </Defs>
              <Rect width="100%" height="100%" fill="url(#infoCoverFade)" />
            </Svg>
          }
        >
          <CachedImage
            source={{ uri }}
            blurRadius={15}
            style={{ width: '100%', height: height + 32, opacity: 0.4 }}
          />
        </MaskedView>
        <Svg
          width="100%"
          height={48}
          style={{ position: 'absolute', bottom: 0, left: 0, right: 0 }}
        >
          <Defs>
            <LinearGradient id="infoBottomFeather" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.background} stopOpacity={0} />
              <Stop
                offset=".72"
                stopColor={colors.background}
                stopOpacity={0.55}
              />
              <Stop offset="1" stopColor={colors.background} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={48} fill="url(#infoBottomFeather)" />
        </Svg>
      </View>
    </View>
  );
}
