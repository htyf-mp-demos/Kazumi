import { useMemo, useState, type ReactNode } from 'react';
import { Linking, View, type TextStyle } from 'react-native';
import { CachedImage as Image } from '@/components/CachedImage';
import { AppText as Text } from '@/components/AppText';
import { NetworkImage } from '@/components/NetworkImage';
import { colors, useThemeColors } from '@/theme/colors';
import {
  bbcodeImages,
  nodeText,
  parseBBCode,
  safeWebUrl,
  smileUrl,
  type BBNode,
} from '@/utils/bbcode';
import type { OpenImageGallery } from '@/utils/photo-view';
/** 对齐 Flutter 的格式、引用、遮罩、图片浏览与三类表情；外链仅允许 HTTP(S)。 */
export function RichText({
  text,
  style: rootStyle,
  onImage,
}: {
  text: string;
  style?: TextStyle;
  onImage: OpenImageGallery;
}) {
  useThemeColors();
  const nodes = useMemo(() => parseBBCode(text), [text]);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const images = useMemo(() => bbcodeImages(nodes), [nodes]);
  const render = (
    items: BBNode[],
    base: TextStyle = {},
    prefix = '',
  ): ReactNode[] =>
    items.map((n, i) => {
      const key = `${prefix}.${i}`;
      if (n.kind === 'text')
        return (
          <Text key={key} style={base}>
            {n.text
              .split(
                /(\((?:bgm\d+|musume_\d+)\)|\(=A=\)|\(=w=\)|\(-w=\)|\(S_S\)|\(=v=\)|\(@_@\)|\(=W=\)|\(TAT\)|\(T_T\)|\(='=\)|\(=3=\)|\(= ='\)|\(=\/\/\/=\)|\(=\.,=\)|\(:P\)|\(LOL\))/gi,
              )
              .map((part, j) => {
                const uri = smileUrl(part);
                return uri ? (
                  <Image
                    key={j}
                    source={{ uri }}
                    accessibilityLabel={part}
                    style={{
                      width: part.startsWith('(musume') ? 50 : 24,
                      height: part.startsWith('(musume') ? 50 : 24,
                    }}
                  />
                ) : (
                  part
                );
              })}
          </Text>
        );
      const style: TextStyle = { ...base };
      if (n.tag === 'b') style.fontWeight = '700';
      if (n.tag === 'i') style.fontStyle = 'italic';
      if (n.tag === 'u') style.textDecorationLine = 'underline';
      if (n.tag === 's') style.textDecorationLine = 'line-through';
      if (n.tag === 'size') {
        const size = Number(n.attr);
        if (Number.isFinite(size))
          style.fontSize = Math.max(10, Math.min(32, size));
      }
      if (
        n.tag === 'color' &&
        /^(#[0-9a-f]{3,8}|red|green|blue|grey|gray|orange|purple|pink|white|black)$/i.test(
          n.attr ?? '',
        )
      )
        style.color = n.attr;
      if (n.tag === 'quote') {
        style.color = colors.textSecondary;
        style.fontStyle = 'italic';
      }
      if (n.tag === 'code') {
        style.fontFamily = 'monospace';
        style.backgroundColor = colors.surfaceMuted;
      }
      if (n.tag === 'mask' || n.tag === 'spoiler') {
        const visible = revealed[key];
        return (
          <Text
            key={key}
            accessibilityRole="button"
            accessibilityLabel={visible ? '隐藏剧透' : '显示剧透'}
            onPress={() => setRevealed(old => ({ ...old, [key]: !old[key] }))}
            style={{
              ...style,
              backgroundColor: visible ? colors.surfaceMuted : '#555555',
              color: visible ? (style.color ?? colors.text) : 'transparent',
            }}
          >
            {visible ? render(n.children, style, key) : nodeText(n.children)}
          </Text>
        );
      }
      if (n.tag === 'url') {
        const url = safeWebUrl(n.attr ?? nodeText(n.children));
        return (
          <Text
            key={key}
            accessibilityRole={url ? 'link' : undefined}
            onPress={
              url
                ? () => {
                    void Linking.openURL(url).catch(() => undefined);
                  }
                : undefined
            }
            style={{ ...style, color: url ? colors.primary : style.color }}
          >
            {render(n.children, style, key)}
          </Text>
        );
      }
      if (n.tag === 'img') {
        const uri = safeWebUrl(nodeText(n.children).trim());
        return uri ? (
          <Text
            key={key}
            onPress={() =>
              onImage(
                images.map(image => image.uri),
                images.findIndex(image => image.node === n),
              )
            }
            accessibilityRole="button"
            accessibilityLabel="查看图片"
          >
            <NetworkImage
              uri={uri}
              resizeMode="contain"
              style={{ width: 160, height: 120 }}
            />
          </Text>
        ) : (
          <Text key={key}>[图片地址无效]</Text>
        );
      }
      return (
        <Text key={key} style={style}>
          {n.tag === 'quote' ? '\n❝ ' : n.tag === 'code' ? '\n' : ''}
          {render(n.children, style, key)}
          {n.tag === 'quote' || n.tag === 'code' ? '\n' : ''}
        </Text>
      );
    });
  return (
    <View>
      <Text
        selectable
        style={[
          { color: colors.text, fontSize: 15, lineHeight: 24 },
          rootStyle,
        ]}
      >
        {render(nodes)}
      </Text>
    </View>
  );
}
