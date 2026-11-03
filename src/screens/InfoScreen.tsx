import { showSourceToast, showSourceMessage } from '@/services/source-toast';
import { InfoActionsMenu } from '@/components/InfoActionsMenu';
import { FlutterLabel } from '@/components/FlutterLabel';
import { useSubjectDetails } from '@/hooks/useSubjectDetails';
import {
  InfoPeopleList,
  InfoPersonRow,
  InfoRelations,
} from '@/components/InfoLists';
import {
  InfoComments,
  InfoReviewEntry,
  SubjectCommentRow,
} from '@/components/InfoComments';
import { InfoOverviewSkeleton } from '@/components/SourceSkeleton';

import { InfoHeaderBackdrop } from '@/components/InfoHeaderBackdrop';
import { InfoHeaderCard } from '@/components/InfoHeaderCard';
import { CollectButton } from '@/components/CollectButton';
import { FlutterText } from '@/components/FlutterText';
import { InfoOverview } from '@/components/InfoOverview';
import { useThemeColors } from '@/theme/colors';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  useWindowDimensions,
  Pressable,
  ScrollView,
  FlatList,
  View,
} from 'react-native';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/components/ScreenHeader';
import { RatingReviewDialog } from '@/components/RatingReviewDialog';
import { AppIcon } from '@/components/AppIcon';
import type { RootStackParamList } from '@/navigation/types';
import { type DetailTab, type JsonObject } from '@/services/content-api';
import { accountRequest, toRemoteType } from '@/services/bangumi-account';
import { changeSourceCollect } from '@/services/source-collect-actions';
import { useCollectDeleteChoice } from '@/components/CollectDeleteWarning';
import { useCollectStore } from '@/stores/collect-store';
import { useSettingsStore } from '@/stores/settings-store';
import { usePluginStore } from '@/stores/plugin-store';
import { colors } from '@/theme/colors';
import {
  getBangumiCover,
  getDisplayName,
  parseBangumiItem,
  type CollectTypeValue,
} from '@/types/bangumi';
const TABS: {
  label: string;
  value: DetailTab | 'overview';
}[] = [
  { label: '概览', value: 'overview' },
  { label: '吐槽', value: 'comments' },
  { label: '角色', value: 'characters' },
  { label: '关联', value: 'subjects' },
  { label: '制作人员', value: 'persons' },
];
type InfoPageRow = { key: string } & (
  | { kind: 'header' | 'tabs' | 'body' | 'reviewEntry' }
  | { kind: 'person'; raw: JsonObject; staff: boolean }
  | { kind: 'comment'; raw: JsonObject; own: boolean; divider: boolean }
);
/** 按 Flutter InfoPage 的封面背景、五标签、追番菜单和浮动观看按钮组织详情。 */
export function InfoScreen() {
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'Info'>>();
  const insets = useSafeAreaInsets();
  const dimensions = useWindowDimensions();
  const [headerOffset, setHeaderOffset] = useState(0);
  const titleOpacity = useRef(new Animated.Value(0)).current;
  const collapsed = headerOffset > 308;
  useEffect(() => {
    const animation = Animated.timing(titleOpacity, {
      toValue: collapsed ? 1 : 0,
      duration: 500,
      easing: Easing.bezier(0.2, 0, 0, 1),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [collapsed, titleOpacity]);
  const list = useRef<FlatList<InfoPageRow>>(null),
    totalOffset = useRef(0),
    innerOffsets = useRef<Record<string, number>>({}),
    pendingOffset = useRef<number | null>(null);
  const [expansion, setExpansion] = useState({ intro: false, tags: false });
  const [tab, setTab] = useState<DetailTab | 'overview'>('overview');
  const details = useSubjectDetails(
    route.params.bangumi,
    tab,
    route.params.loadAccountInterest,
  );
  const { item, metadataLoading } = details;
  const comments = details.tabs.comments;

  const collected = useCollectStore(s =>
    s.items.find(x => x.bangumi.id === item.id),
  );
  const { chooseDelete, dialog: collectWarning } = useCollectDeleteChoice();
  const review = useCollectStore(s => s.review);
  const settings = useSettingsStore(s => s.settings);
  const rules = usePluginStore(s => s.installedRules);

  const [sheet, setSheet] = useState<'review' | null>(null);
  const hasReview = !!(
    (item.interest?.rate ?? 0) > 0 || item.interest?.comment.trim()
  );
  const ownReview = useMemo(
    () =>
      item.interest?.user && hasReview
        ? { user: item.interest.user, comment: item.interest }
        : undefined,
    [item.interest, hasReview],
  );
  const listRows = useMemo<InfoPageRow[]>(() => {
    const rows: InfoPageRow[] = [
      { key: 'header', kind: 'header' },
      { key: 'tabs', kind: 'tabs' },
    ];
    if (
      (tab === 'characters' || tab === 'persons') &&
      details.tabs[tab].rows.length
    )
      return [
        ...rows,
        ...details.tabs[tab].rows.map(
          (raw, index): InfoPageRow => ({
            key: `${tab}-${(raw.person ?? raw).id}-${index}`,
            kind: 'person',
            raw,
            staff: tab === 'persons',
          }),
        ),
      ];
    if (tab === 'comments' && (comments.rows.length || ownReview)) {
      if (!ownReview) rows.push({ key: 'reviewEntry', kind: 'reviewEntry' });
      const visible = ownReview
        ? [
            ownReview,
            ...comments.rows.filter(row => row.user?.id !== ownReview.user.id),
          ]
        : comments.rows;
      visible.forEach((raw, index) =>
        rows.push({
          key: `comment-${raw.user?.id}-${index}`,
          kind: 'comment',
          raw,
          own: raw === ownReview,
          divider: index > 0,
        }),
      );
      return rows;
    }
    return [...rows, { key: `body-${tab}`, kind: 'body' }];
  }, [tab, details.tabs, comments.rows, ownReview]);
  function changeTab(next: typeof tab) {
    if (next === tab) return;
    innerOffsets.current[tab] = Math.max(0, totalOffset.current - 308);
    pendingOffset.current =
      Math.min(308, totalOffset.current) + (innerOffsets.current[next] ?? 0);
    setTab(next);
  }
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (pendingOffset.current !== null) {
        list.current?.scrollToOffset({
          offset: pendingOffset.current,
          animated: false,
        });
        pendingOffset.current = null;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [tab]);
  function openCharacter(row: JsonObject) {
    nav.navigate('Character', {
      id: Number(row.id),
      name: String(row.name ?? ''),
      relation: String(row.relation ?? ''),
      actorNames: Array.from(
        new Set<string>(
          (row.actors ?? [])
            .map((actor: { name?: string }) => String(actor.name ?? '').trim())
            .filter(Boolean),
        ),
      ),
    });
  }
  function openReview() {
    if (!settings.bangumiAccessToken.trim()) {
      showSourceMessage('请先在同步设置中绑定 Bangumi');
      return;
    }
    if (!collected) {
      showSourceMessage('请先追番');
      return;
    }
    setSheet('review');
  }
  function watch() {
    if (!rules.length) {
      showSourceToast({
        message: '还没有规则，无法开始观看',
        duration: 4000,
        actionLabel: '添加规则',
        onAction: () => {
          if (live.current) nav.navigate('PluginManage');
        },
      });
      return;
    }
    nav.navigate('SourcePicker', { bangumi: item });
  }
  function changeCollect(type: CollectTypeValue) {
    if (useCollectStore.getState().getCollectType(item.id) === type) return;
    setSheet(null);
    void changeSourceCollect(item, type, {
      chooseDelete,
      toast: showSourceMessage,
    }).catch(() => showSourceMessage('修改收藏状态失败，请稍后重试'));
  }
  function renderRow({ item: row }: { item: InfoPageRow }) {
    const showState =
      tab !== 'overview' &&
      tab !== 'comments' &&
      details.tabs[tab].rows.length === 0 &&
      (details.tabs[tab].hasLoaded || details.tabs[tab].phase === 'error');
    if (row.kind === 'header')
      return (
        <View
          style={{
            height: 308,
            paddingHorizontal: 16 + Math.max(insets.left, insets.right),
            paddingBottom: 8,
            opacity: Math.max(0, Math.min(1, (308 - headerOffset) / 56)),
          }}
        >
          <InfoHeaderCard
            item={item}
            loading={metadataLoading}
            type={collected?.type ?? 0}
            onCollect={changeCollect}
          />
        </View>
      );
    if (row.kind === 'tabs')
      return (
        <View style={{ backgroundColor: colors.background }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{
              minWidth: dimensions.width,
              justifyContent: 'center',
            }}
          >
            {TABS.map(t => (
              <Pressable
                key={t.value}
                accessibilityRole="tab"
                accessibilityState={{ selected: tab === t.value }}
                onPress={() => changeTab(t.value)}
                style={{
                  minHeight: 48,
                  paddingHorizontal: 16,
                  justifyContent: 'center',
                }}
              >
                <View
                  style={{
                    height: 48,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <FlutterLabel
                    variant="titleSmall"
                    style={{
                      color:
                        tab === t.value ? colors.primary : colors.textSecondary,
                    }}
                  >
                    {t.label}
                  </FlutterLabel>
                  {tab === t.value ? (
                    <View
                      style={{
                        position: 'absolute',
                        bottom: 0,
                        left: 0,
                        right: 0,
                        height: 3,
                        borderTopLeftRadius: 3,
                        borderTopRightRadius: 3,
                        backgroundColor: colors.primary,
                      }}
                    />
                  ) : null}
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      );
    if (row.kind === 'body')
      return (
        <View
          style={{
            paddingHorizontal: showState ? 0 : 16,
            paddingVertical: tab === 'overview' ? 16 : 0,
            width: '100%',
            maxWidth: showState ? undefined : 982,
            alignSelf: 'center',
            minHeight: showState
              ? Math.max(
                  0,
                  dimensions.height - insets.top - 104 - insets.bottom,
                )
              : undefined,
            justifyContent: showState ? 'center' : undefined,
          }}
        >
          {metadataLoading && tab === 'overview' ? (
            <InfoOverviewSkeleton
              width={Math.min(950, dimensions.width - 32)}
            />
          ) : null}
          <InfoOverview
            key={item.id}
            expansion={expansion}
            onExpansion={setExpansion}
            item={item}
            visible={tab === 'overview' && !metadataLoading}
            onTag={tag => nav.navigate('Search', { tag })}
          />
          {tab === 'characters' || tab === 'persons' ? (
            <InfoPeopleList
              state={details.tabs[tab]}
              staff={tab === 'persons'}
              onRetry={() => void details.load(tab)}
              onCharacter={row =>
                nav.navigate('Character', {
                  id: Number(row.id),
                  name: String(row.name ?? ''),
                  relation: String(row.relation ?? ''),
                  actorNames: Array.from(
                    new Set<string>(
                      (row.actors ?? [])
                        .map((actor: { name?: string }) =>
                          String(actor.name ?? '').trim(),
                        )
                        .filter(Boolean),
                    ),
                  ),
                })
              }
            />
          ) : null}
          {tab === 'subjects' ? (
            <InfoRelations
              state={details.tabs.subjects}
              width={Math.min(950, dimensions.width - 32)}
              onRetry={() => void details.load('subjects')}
              onOpen={row =>
                nav.push('Info', { bangumi: parseBangumiItem(row) })
              }
            />
          ) : null}
          {tab === 'comments' ? (
            <InfoComments
              state={comments}
              availableHeight={Math.max(
                0,
                dimensions.height - insets.top - 104 - insets.bottom,
              )}
              hasReview={
                !!(
                  (item.interest?.rate ?? 0) > 0 ||
                  item.interest?.comment.trim()
                )
              }
              own={
                item.interest?.user &&
                (item.interest.rate > 0 || item.interest.comment.trim())
                  ? { user: item.interest.user, comment: item.interest }
                  : undefined
              }
              onReview={openReview}
              onRetry={() => void details.load('comments')}
            />
          ) : null}
        </View>
      );
    return (
      <View
        style={{
          paddingHorizontal: 16,
          width: '100%',
          maxWidth: 982,
          alignSelf: 'center',
        }}
      >
        {row.kind === 'person' ? (
          <InfoPersonRow
            raw={row.raw}
            staff={row.staff}
            onCharacter={openCharacter}
          />
        ) : row.kind === 'reviewEntry' ? (
          <InfoReviewEntry hasReview={hasReview} onReview={openReview} />
        ) : row.kind === 'comment' ? (
          <SubjectCommentRow
            row={row.raw}
            own={row.own}
            divider={row.divider}
            onReview={openReview}
          />
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {collectWarning}
      {!metadataLoading ? (
        <InfoHeaderBackdrop
          uri={getBangumiCover(item)}
          height={insets.top + 364}
          offset={Math.min(308, headerOffset)}
        />
      ) : null}
      <ScreenHeader
        title={getDisplayName(item)}
        backgroundColor="transparent"
        centerTitle={false}
        showBack
        onBack={() => nav.goBack()}
        titleContent={
          <Animated.View style={{ flex: 1, opacity: titleOpacity }}>
            <FlutterText variant="titleLarge" numberOfLines={1}>
              {getDisplayName(item)}
            </FlutterText>
          </Animated.View>
        }
        right={
          <View style={{ flexDirection: 'row' }}>
            {collapsed ? (
              <CollectButton
                type={collected?.type ?? 0}
                onChange={changeCollect}
              />
            ) : null}
            <InfoActionsMenu item={item} />
          </View>
        }
      />
      <FlatList<InfoPageRow>
        ref={list}
        data={listRows}
        renderItem={renderRow}
        keyExtractor={row => row.key}
        initialNumToRender={8}
        maxToRenderPerBatch={8}
        windowSize={3}
        stickyHeaderIndices={[1]}
        scrollEventThrottle={16}
        onMomentumScrollEnd={event => {
          const { contentOffset, contentSize, layoutMeasurement } =
            event.nativeEvent;
          if (
            tab === 'comments' &&
            comments.rows.length &&
            comments.phase !== 'loading' &&
            contentSize.height - contentOffset.y - layoutMeasurement.height <
              200
          )
            void details.load('comments', true);
        }}
        onScrollEndDrag={event => {
          const { contentOffset, contentSize, layoutMeasurement, velocity } =
            event.nativeEvent;
          if (
            Math.abs(velocity?.y ?? 0) < 0.01 &&
            tab === 'comments' &&
            comments.rows.length &&
            comments.phase !== 'loading' &&
            contentSize.height - contentOffset.y - layoutMeasurement.height <
              200
          )
            void details.load('comments', true);
        }}
        onScroll={event => {
          totalOffset.current = Math.max(0, event.nativeEvent.contentOffset.y);
          setHeaderOffset(Math.min(309, totalOffset.current));
        }}
        contentContainerStyle={{
          paddingBottom: insets.bottom,
          minHeight: dimensions.height - insets.top - 56 + 308,
        }}
        ListFooterComponent={
          tab === 'comments' && (comments.rows.length || ownReview) ? (
            <View style={{ height: 96 }} />
          ) : null
        }
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="开始观看"
        onPress={watch}
        style={{
          position: 'absolute',
          right: 16,
          bottom: insets.bottom + 16,
          height: 56,
          paddingLeft: 16,
          paddingRight: 20,
          borderRadius: 16,
          backgroundColor: colors.primarySoft,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          elevation: 6,
          boxShadow: [
            {
              offsetX: 0,
              offsetY: 3,
              blurRadius: 5,
              spreadDistance: -1,
              color: '#00000033',
            },
            { offsetX: 0, offsetY: 6, blurRadius: 10, color: '#00000024' },
            { offsetX: 0, offsetY: 1, blurRadius: 18, color: '#0000001f' },
          ],
        }}
      >
        {({ pressed }) => (
          <>
            {pressed ? (
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: 0,
                  borderRadius: 16,
                  backgroundColor: colors.onPrimaryContainer + '1a',
                }}
              />
            ) : null}
            <AppIcon name="play" size={24} color={colors.onPrimaryContainer} />
            <FlutterLabel
              variant="labelLarge"
              style={{ color: colors.onPrimaryContainer }}
            >
              开始观看
            </FlutterLabel>
          </>
        )}
      </Pressable>

      {sheet === 'review' ? (
        <RatingReviewDialog
          item={item}
          onClose={() => setSheet(null)}
          onSubmit={async payload => {
            if (!collected) throw Error('请先追番');
            const editing =
              (item.interest?.rate ?? 0) > 0 || !!item.interest?.comment.trim();
            await accountRequest(`/v0/users/-/collections/${item.id}`, {
              method: 'POST',
              body: JSON.stringify({
                type: toRemoteType[collected.type],
                rate: payload.score,
                comment: payload.comment,
                tags: payload.tags,
              }),
            });
            review(item.id, {
              rating: payload.score,
              comment: payload.comment,
              tags: payload.tags,
            });
            details.applyReview(payload);
            await Promise.all([
              details.reload('comments'),
              details.refreshMetadata(),
            ]);
            if (live.current)
              showSourceMessage(editing ? '吐槽已更新' : '吐槽已发表');
            return true;
          }}
        />
      ) : null}
    </View>
  );
}
