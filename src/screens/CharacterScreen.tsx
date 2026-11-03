import { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import {
  useNavigation,
  useRoute,
  useIsFocused,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import {
  BottomSheetFlatList,
  BottomSheetModalProvider,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import {
  SourceAdaptiveSheet,
  sourceSheetSize,
} from '@/components/SourcePickerSheet';
import {
  SourceSheetPager,
  useSheetPageFocus,
} from '@/components/SourceSheetPager';
import { CharacterProfile } from '@/components/CharacterProfile';
import { InfoListError } from '@/components/InfoLists';
import { SourceState } from '@/components/SourceState';
import { SkeletonBone, SourceSkeleton } from '@/components/SourceSkeleton';
import {
  UserCommentCard,
  UserCommentSkeleton,
} from '@/components/UserCommentCard';
import { useCharacterDetails } from '@/hooks/useCharacterDetails';
import type { JsonObject } from '@/services/content-api';
import type { RootStackParamList } from '@/navigation/types';
import { useThemeColors } from '@/theme/colors';

/** Canonical 75% CharacterPage adaptive sheet; image preview returns to the preserved page. */
export function CharacterScreen() {
  useThemeColors();
  const { params } = useRoute<RouteProp<RootStackParamList, 'Character'>>(),
    nav = useNavigation<StackNavigationProp<RootStackParamList>>(),
    focused = useIsFocused(),
    screen = useWindowDimensions();
  const { width } = sourceSheetSize(screen.width, screen.height),
    details = useCharacterDetails(params.id),
    [expanded, setExpanded] = useState<Record<string, boolean>>({}),
    [commentsHeight, setCommentsHeight] = useState(0);
  useEffect(() => setExpanded({}), [details.comments]);
  const openImage = (uri: string) =>
    nav.push('ImagePreview', { imageUrls: [uri] });
  const openGallery = (imageUrls: string[], initialIndex: number) =>
    nav.push('ImagePreview', { imageUrls, initialIndex });
  const info =
    details.character?.id === 0 ? (
      <View style={{ flex: 1, justifyContent: 'center' }}>
        <InfoListError
          title="人物资料加载失败"
          onRetry={() => void details.loadCharacter()}
        />
      </View>
    ) : (
      <BottomSheetScrollView
        focusHook={useSheetPageFocus}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
      >
        {details.character ? (
          <CharacterProfile
            character={details.character}
            name={params.name}
            relation={params.relation}
            actors={params.actorNames ?? []}
            width={Math.max(0, width - 48)}
            onImage={openImage}
          />
        ) : (
          <SourceSkeleton height={424}>
            <SkeletonBone height={300} radius={28} />
            <View style={{ height: 24 }} />
            {Array.from({ length: 5 }, (_, index) => (
              <View key={index} style={{ paddingVertical: 3 }}>
                <SkeletonBone
                  height={14}
                  width={index === 4 ? '65%' : '100%'}
                />
              </View>
            ))}
          </SourceSkeleton>
        )}
      </BottomSheetScrollView>
    );
  const comments = (
    <BottomSheetFlatList<JsonObject>
      onLayout={event => setCommentsHeight(event.nativeEvent.layout.height)}
      focusHook={useSheetPageFocus}
      showsVerticalScrollIndicator={false}
      data={details.commentsPhase === 'loaded' ? details.comments : []}
      keyExtractor={(row, index) => `${row.id ?? row.user?.id ?? ''}-${index}`}
      initialNumToRender={4}
      windowSize={3}
      maxToRenderPerBatch={4}
      contentContainerStyle={{
        flexGrow: 1,
        paddingHorizontal: 24,
        paddingBottom: 24,
      }}
      renderItem={({ item, index }) => (
        <UserCommentCard
          row={item}
          expanded={!!expanded[`${item.id ?? item.user?.id ?? ''}-${index}`]}
          onToggle={() => {
            const key = `${item.id ?? item.user?.id ?? ''}-${index}`;
            setExpanded(previous => ({ ...previous, [key]: !previous[key] }));
          }}
          onImage={openGallery}
        />
      )}
      ListEmptyComponent={
        details.commentsPhase === 'loading' ? (
          <>
            {[0, 1, 2].map(index => (
              <UserCommentSkeleton key={index} />
            ))}
          </>
        ) : (
          <View
            style={{
              minHeight: Math.max(0, commentsHeight - 24),
              justifyContent: 'center',
            }}
          >
            {details.commentsPhase === 'error' ? (
              <InfoListError
                title="人物吐槽加载失败"
                onRetry={() => void details.loadComments()}
              />
            ) : (
              <SourceState title="还没有评论" icon="chatOutline" />
            )}
          </View>
        )
      }
    />
  );
  return (
    <BottomSheetModalProvider>
      <SourceAdaptiveSheet
        visible
        active={focused}
        title={params.name.trim() || '人物'}
        onClose={() => nav.goBack()}
      >
        <SourceSheetPager
          labels={['资料', '吐槽']}
          width={width}
          active={focused}
        >
          {index => (index === 0 ? info : comments)}
        </SourceSheetPager>
      </SourceAdaptiveSheet>
    </BottomSheetModalProvider>
  );
}
