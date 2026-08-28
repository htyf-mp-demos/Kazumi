import { useCallback, useEffect, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import type { RouteProp } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';

import { BangumiCard } from '@/components/BangumiCard';
import { EmptyState, LoadingView } from '@/components/LoadingView';
import { ScreenHeader } from '@/components/ScreenHeader';
import type { RootStackParamList } from '@/navigation/types';
import { searchBangumiSubjects } from '@/services/bangumi-api';
import { colors, radii, spacing } from '@/theme/colors';
import type { BangumiItem } from '@/types/bangumi';

export function SearchScreen() {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Search'>>();
  const [keyword, setKeyword] = useState(route.params?.tag ?? '');
  const [items, setItems] = useState<BangumiItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);

  const runSearch = useCallback(async () => {
    const q = keyword.trim();
    if (!q) {
      return;
    }
    setLoading(true);
    setError(null);
    setSearched(true);
    try {
      setItems(await searchBangumiSubjects(q));
    } catch (e) {
      setError(String(e));
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [keyword]);

  useEffect(() => {
    if (route.params?.tag) {
      void runSearch();
    }
  }, [route.params?.tag, runSearch]);

  return (
    <View style={styles.root}>
      <ScreenHeader title="搜索" showBack onBack={() => navigation.goBack()} />
      <View style={styles.searchBar}>
        <TextInput
          style={styles.input}
          value={keyword}
          onChangeText={setKeyword}
          placeholder="输入番剧名、标签…"
          placeholderTextColor={colors.textTertiary}
          accessibilityLabel="搜索番剧"
          autoCapitalize="none"
          returnKeyType="search"
          onSubmitEditing={() => void runSearch()}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="提交搜索"
          disabled={loading || !keyword.trim()}
          style={({ pressed }) => [
            styles.searchBtn,
            (loading || !keyword.trim()) && styles.searchBtnDisabled,
            pressed && styles.searchBtnPressed,
          ]}
          onPress={() => void runSearch()}
        >
          <Text style={styles.searchBtnText}>搜索</Text>
        </Pressable>
      </View>
      {loading ? <LoadingView label="搜索中…" /> : null}
      {!loading && error ? (
        <EmptyState
          message={error}
          actionLabel="重新搜索"
          onAction={() => void runSearch()}
        />
      ) : null}
      {!loading && searched && !error && items.length === 0 ? (
        <EmptyState message="没有找到相关番剧" />
      ) : null}
      <FlatList
        data={items}
        keyExtractor={item => String(item.id)}
        numColumns={3}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <BangumiCard
            item={item}
            onPress={() => navigation.navigate('Info', { bangumi: item })}
          />
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  searchBar: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
  input: {
    flex: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.sm,
    minHeight: 48,
    backgroundColor: colors.surface,
    fontSize: 15,
    color: colors.text,
  },
  searchBtn: {
    justifyContent: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  searchBtnText: {
    color: colors.onPrimary,
    fontWeight: '600',
  },
  searchBtnDisabled: {
    opacity: 0.42,
  },
  searchBtnPressed: {
    backgroundColor: colors.primaryPressed,
  },
  list: {
    paddingHorizontal: 10,
    paddingBottom: 24,
  },
});
