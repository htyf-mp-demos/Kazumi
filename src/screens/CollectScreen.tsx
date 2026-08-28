import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';

import { BangumiCard } from '@/components/BangumiCard';
import { EmptyState } from '@/components/LoadingView';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SegmentedTabs } from '@/components/SegmentedTabs';
import type { RootStackParamList } from '@/navigation/types';
import { useCollectStore } from '@/stores/collect-store';
import { colors } from '@/theme/colors';
import { COLLECT_TAB_LABELS, COLLECT_TAB_TYPES } from '@/types/bangumi';

export function CollectScreen() {
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const [tabIndex, setTabIndex] = useState(0);
  const listByType = useCollectStore(s => s.listByType);
  const collectType = COLLECT_TAB_TYPES[tabIndex] ?? COLLECT_TAB_TYPES[0];
  const items = useMemo(
    () => listByType(collectType),
    [collectType, listByType],
  );

  return (
    <View style={styles.root}>
      <ScreenHeader title="追番" subtitle="本地收藏列表" large />
      <SegmentedTabs
        labels={COLLECT_TAB_LABELS}
        selectedIndex={tabIndex}
        onChange={setTabIndex}
        accessibilityLabel="收藏状态"
      />
      {items.length === 0 ? (
        <EmptyState
          message={`还没有「${COLLECT_TAB_LABELS[tabIndex]}」番剧`}
          description="在番剧详情页选择收藏状态后，会自动出现在这里"
          icon="collection"
          fill
        />
      ) : (
        <FlatList
          data={items}
          keyExtractor={item => String(item.bangumi.id)}
          numColumns={3}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          renderItem={({ item }) => (
            <BangumiCard
              item={item.bangumi}
              onPress={() =>
                navigation.navigate('Info', { bangumi: item.bangumi })
              }
            />
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    paddingHorizontal: 10,
    paddingBottom: 24,
  },
});
