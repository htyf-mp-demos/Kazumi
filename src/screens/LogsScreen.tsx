import { showSourceToast } from '@/services/source-toast';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Clipboard from '@react-native-clipboard/clipboard';
import { ScreenHeader } from '@/components/ScreenHeader';
import {
  AppIcon,
  settingsBackIcon,
  type AppIconName,
} from '@/components/AppIcon';
import { SourceState } from '@/components/SourceState';
import { FlutterLoadingIndicator } from '@/components/FlutterLoadingIndicator';
import { MaterialButton } from '@/components/MaterialUi';
import { useSettingsPane } from '@/navigation/SettingsPaneContext';
import { clearLogs, useLogStore } from '@/services/logger';
import { readLogFile } from '@/services/log-file';
import { colors, useThemeColors } from '@/theme/colors';

const notify = (message: string) =>
  showSourceToast({ message, bottomOffset: 64 });

/** Source LogsPage: first 50 lines, +100 at 80%, horizontal clipping and full copy. */
export function LogsScreen() {
  useThemeColors();
  const nav = useNavigation(),
    pane = useSettingsPane(),
    insets = useSafeAreaInsets(),
    dimensions = useWindowDimensions();
  const [content, setContent] = useState(''),
    [lines, setLines] = useState<string[]>([]),
    [count, setCount] = useState(0);
  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false),
    [height, setHeight] = useState(0);
  const live = useRef(true);
  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
    try {
      const value = await readLogFile(useLogStore.getState().entries);
      if (!live.current) return;
      const rows = value.exists ? value.content.split('\n') : [];
      setContent(value.content);
      setLines(rows);
      setCount(Math.min(50, rows.length));
    } catch {
      if (live.current) setFailed(true);
    } finally {
      if (live.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    live.current = true;
    void load();
    return () => {
      live.current = false;
    };
  }, [load]);
  const clear = async () => {
    try {
      await clearLogs();
      if (live.current) {
        setContent('');
        setLines([]);
        setCount(0);
      }
    } catch (error) {
      if (live.current) notify(`清空失败: ${String(error)}`);
    }
  };
  const copy = () => {
    try {
      Clipboard.setString(content);
      notify('已复制到剪贴板');
    } catch (error) {
      notify(`复制失败: ${String(error)}`);
    }
  };
  const fab = (icon: AppIconName, label: string, onPress: () => void) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({
        width: 56,
        height: 56,
        borderRadius: 16,
        backgroundColor: colors.primarySoft,
        alignItems: 'center',
        justifyContent: 'center',
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.24,
        shadowRadius: 5,
        elevation: 6,
        opacity: pressed ? 0.85 : 1,
      })}
    >
      <AppIcon name={icon} size={24} color={colors.onPrimaryContainer} />
    </Pressable>
  );
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: colors.background,
        paddingBottom: pane ? 0 : insets.bottom,
      }}
    >
      <ScreenHeader
        title="日志"
        showBack
        backIcon={settingsBackIcon}
        onBack={() => nav.goBack()}
      />
      <View
        onLayout={event => setHeight(event.nativeEvent.layout.height)}
        style={{
          flex: 1,
          marginLeft: pane ? 0 : insets.left,
          marginRight: pane ? 0 : insets.right,
        }}
      >
        {loading ? (
          <View
            style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}
          >
            <FlutterLoadingIndicator />
          </View>
        ) : failed ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <SourceState
              title="无法读取日志"
              icon="receipt"
              error
              message="请稍后重新加载。"
              actions={
                <MaterialButton
                  label="重试"
                  icon="refresh"
                  onPress={() => void load()}
                />
              }
            />
          </View>
        ) : !lines.length ? (
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <SourceState title="还没有日志记录" icon="receipt" />
          </View>
        ) : (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ height }}
          >
            <View style={{ width: Math.max(600, dimensions.width), height }}>
              <FlatList
                data={lines.slice(0, count)}
                keyExtractor={(_, index) => String(index)}
                contentContainerStyle={{ padding: 16 }}
                showsVerticalScrollIndicator={false}
                onScroll={event => {
                  const { contentOffset, contentSize, layoutMeasurement } =
                    event.nativeEvent;
                  if (
                    contentOffset.y >=
                      (contentSize.height - layoutMeasurement.height) * 0.8 &&
                    count < lines.length
                  )
                    setCount(old => Math.min(lines.length, old + 100));
                }}
                scrollEventThrottle={16}
                renderItem={({ item }) => (
                  <Text
                    selectable
                    numberOfLines={1}
                    ellipsizeMode="clip"
                    style={{
                      fontFamily:
                        Platform.OS === 'ios' ? 'Courier' : 'monospace',
                      fontSize: 12,
                      lineHeight: 17.16,
                      letterSpacing: 0.25,
                      color: colors.text,
                      marginBottom: 4,
                      includeFontPadding: false,
                    }}
                  >
                    {item || ' '}
                  </Text>
                )}
              />
            </View>
          </ScrollView>
        )}
        <View
          style={{
            position: 'absolute',
            bottom: 16,
            right: 16,
            flexDirection: 'row',
            gap: 15,
          }}
        >
          {fab('clearAll', '清空日志', () => void clear())}
          {fab('copyPlain', '复制日志', copy)}
        </View>
      </View>
    </View>
  );
}
