import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { MaterialMenu } from '@/components/MaterialMenu';
import { PageOverlay } from '@/components/PageOverlay';
import { AppText } from '@/components/AppText';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
import { materialText } from '@/theme/material-text';
import { SourceIconButton } from '@/components/SourceIconButton';
import type { MenuAnchor } from '@/components/RuleCard';
import { measureFlutterTextWidth } from '@/services/flutter-font';
const labels = [
  '修改此来源的检索词',
  '使用别名检索此来源',
  '重新检索此来源',
  '在浏览器中打开',
] as const;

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
    [menuMounted, setMenuMounted] = useState(false),
    dimensions = useWindowDimensions(),
    measurement = useRef(0);
  const systemFont = useSourceSystemFont();
  const [nativeWidths, setNativeWidths] = useState<{ key: string; widths: number[] }>({
    key: '',
    widths: [],
  });
  const metricKey = `${systemFont}:${dimensions.fontScale}`;
  const invalidateMeasurement = useCallback(() => {
    measurement.current++;
  }, []);
  useLayoutEffect(() => {
    setAnchor(null);
    setMenuMounted(false);
    return invalidateMeasurement;
  }, [dimensions.width, dimensions.height, focused, invalidateMeasurement, name]);
  const toggle = () => {
    if (!focused) return;
    const request = ++measurement.current;
    if (anchor) {
      setAnchor(null);
      return;
    }
    ref.current?.measureInWindow((x, y, width, height) => {
      if (measurement.current === request && width > 0 && height > 0) {
        setAnchor({ x, y, width, height });
        setMenuMounted(true);
      }
    });
  };
  const measured = labels.map(label =>
    systemFont ? undefined : measureFlutterTextWidth(
      label,
      14 * dimensions.fontScale,
      500,
      0.1 * dimensions.fontScale,
    ),
  );
  const width = Math.max(144, ...labels.map((label, index) =>
    32 + (measured[index] ??
      (nativeWidths.key === metricKey ? nativeWidths.widths[index] : undefined) ??
      label.length * 14 * dimensions.fontScale),
  ));
  return (
    <>
      <View ref={ref} collapsable={false}>
        <SourceIconButton
          label={`${name} 的更多操作`}
          icon="more"
          iconSize={20}
          showTooltip={false}
          onPress={toggle}
        />
      </View>
      {anchor && focused && measured.some(value => value === undefined) ? (
        <View
          pointerEvents="none"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ position: 'absolute', opacity: 0, width: 1000 }}
        >
          {labels.map((label, index) => measured[index] === undefined ? (
            <AppText
              key={label}
              sourceSystemFont={systemFont}
              style={materialText.labelLarge}
              onTextLayout={({ nativeEvent }) => {
                const width = nativeEvent.lines[0]?.width;
                if (!width) return;
                setNativeWidths(previous => {
                  const widths = previous.key === metricKey ? [...previous.widths] : [];
                  if (widths[index] === width) return previous;
                  widths[index] = width;
                  return { key: metricKey, widths };
                });
              }}
            >
              {label}
            </AppText>
          ) : null)}
        </View>
      ) : null}
      {menuMounted && focused ? (
        <PageOverlay>
          <MaterialMenu
            animated
            anchor={anchor}
            width={width}
            screenPadding={0}
            onClose={() => setAnchor(null)}
            onDismissed={() => setMenuMounted(false)}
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
