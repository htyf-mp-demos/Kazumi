import { useEffect, useRef, useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
import { AppIcon } from '@/components/AppIcon';
import type { MenuAnchor } from '@/components/RuleCard';
import { measureFlutterTextWidth } from '@/services/flutter-font';
import { colors } from '@/theme/colors';
/** Portal children receive owner focus explicitly; no navigation context exists here. */
export function SourceMenu({
  name,
  focused,
  onSearch,
  onAlias,
  onRetry,
  onBrowser,
}: {
  name: string;
  focused: boolean;
  onSearch: () => void;
  onAlias: () => void;
  onRetry: () => void;
  onBrowser: () => void;
}) {
  const ref = useRef<View>(null),
    [anchor, setAnchor] = useState<MenuAnchor | null>(null),
    dimensions = useWindowDimensions();
  useEffect(
    () => setAnchor(null),
    [dimensions.width, dimensions.height, focused],
  );
  const labels = [
    '修改此来源的检索词',
    '使用别名检索此来源',
    '重新检索此来源',
    '在浏览器中打开',
  ];
  const width = Math.max(
    144,
    ...labels.map(
      label =>
        32 +
        (measureFlutterTextWidth(
          label,
          14 * dimensions.fontScale,
          500,
          0.1 * dimensions.fontScale,
        ) ?? label.length * 14 * dimensions.fontScale),
    ),
  );
  return (
    <>
      <Pressable
        ref={ref}
        collapsable={false}
        accessibilityRole="button"
        accessibilityLabel={`${name} 的更多操作`}
        onPress={() =>
          ref.current?.measureInWindow((x, y, w, h) =>
            setAnchor({ x, y, width: w, height: h }),
          )
        }
        style={({ pressed }) => ({
          width: 48,
          height: 48,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 24,
          backgroundColor: pressed ? colors.text + '14' : 'transparent',
        })}
      >
        <AppIcon name="more" size={20} />
      </Pressable>
      {anchor && focused ? (
        <PageOverlay>
          <MaterialMenu
            animated
            anchor={anchor}
            width={width}
            screenPadding={0}
            onClose={() => setAnchor(null)}
            items={[
              { label: labels[0], onPress: onSearch },
              { label: labels[1], onPress: onAlias },
              { label: labels[2], onPress: onRetry },
              { label: labels[3], onPress: onBrowser },
            ]}
          />
        </PageOverlay>
      ) : null}
    </>
  );
}
