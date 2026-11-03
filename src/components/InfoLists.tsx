import { Pressable, View, useWindowDimensions } from 'react-native';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { SourceStateAction } from '@/components/SourceStateAction';
import { SourceState } from '@/components/SourceState';
import { SourceNetworkImage } from '@/components/SourceNetworkImage';
import { SkeletonBone, SourceSkeleton } from '@/components/SourceSkeleton';
import type { SubjectTabState } from '@/services/subject-session';
import type { JsonObject } from '@/services/content-api';
import { colors, useThemeColors } from '@/theme/colors';

export function InfoPeopleList({
  state,
  staff = false,
  onRetry,
  onCharacter,
}: {
  state: SubjectTabState;
  staff?: boolean;
  onRetry: () => void;
  onCharacter: (row: JsonObject) => void;
}) {
  useThemeColors();
  const { fontScale } = useWindowDimensions();
  if (state.rows.length)
    return (
      <View>
        {state.rows.map((raw, index) => (
          <InfoPersonRow
            key={`${(raw.person ?? raw).id}-${index}`}
            raw={raw}
            staff={staff}
            onCharacter={onCharacter}
          />
        ))}
      </View>
    );
  if (state.phase === 'error')
    return (
      <InfoListError
        title={staff ? '制作人员加载失败' : '角色列表加载失败'}
        onRetry={onRetry}
      />
    );
  if (state.hasLoaded)
    return (
      <SourceState
        icon={staff ? 'groups' : 'people'}
        title={staff ? '暂无制作人员信息' : '暂无角色信息'}
      />
    );
  // Bone.text has fixed 14pt metrics; ListTile still follows the source text scale.
  return (
    <View>
      {Array.from({ length: staff ? 8 : 4 }, (_, index) => (
        <SourceSkeleton key={index} height={Math.max(72, 48 + 24 * fontScale)}>
          <View
            style={{
              height: '100%',
              flexDirection: 'row',
              alignItems: 'center',
              paddingLeft: 16,
              paddingRight: 24,
            }}
          >
            <SkeletonBone width={36} height={36} />
            <View style={{ marginLeft: 20, gap: 6 }}>
              <SkeletonBone width={100} height={14} />
              <SkeletonBone width={80} height={14} />
            </View>
          </View>
        </SourceSkeleton>
      ))}
    </View>
  );
}

export function InfoPersonRow({
  raw,
  staff = false,
  onCharacter,
}: {
  raw: JsonObject;
  staff?: boolean;
  onCharacter: (row: JsonObject) => void;
}) {
  useThemeColors();
  const row = staff ? raw.person : raw;
  const subtitle = staff
    ? String(row.nameCN ?? '')
    : String(raw.actors?.[0]?.name ?? '');
  const relation = String(
    staff ? (raw.relations?.[0] ?? '') : (row.relation ?? ''),
  );
  const body = (
    <>
      <SourceNetworkImage
        uri={String(row.images?.grid ?? '')}
        width={40}
        avatar
      />
      <View style={{ flex: 1, marginLeft: 16 }}>
        <FlutterText
          variant="bodyLarge"
          numberOfLines={1}
          style={{ color: colors.text }}
        >
          {String(row.name ?? '')}
        </FlutterText>
        {subtitle ? (
          <FlutterText
            variant="bodyMedium"
            style={{ color: colors.textSecondary }}
          >
            {subtitle}
          </FlutterText>
        ) : null}
      </View>
      <View style={{ marginLeft: 16 }}>
        <FlutterLabel
          variant="labelSmall"
          style={{ color: colors.textSecondary }}
        >
          {relation}
        </FlutterLabel>
      </View>
    </>
  );
  const style = {
    minHeight: subtitle ? 72 : 56,
    paddingLeft: 16,
    paddingRight: 24,
    paddingVertical: 8,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
  };
  return staff ? (
    <View style={style}>{body}</View>
  ) : (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={[row.name, subtitle, relation]
        .filter(Boolean)
        .join('，')}
      onPress={() => onCharacter(row)}
      style={({ pressed }) => [
        style,
        {
          backgroundColor: pressed ? colors.text + '14' : 'transparent',
        },
      ]}
    >
      {body}
    </Pressable>
  );
}

export function InfoRelations({
  state,
  width,
  onRetry,
  onOpen,
}: {
  state: SubjectTabState;
  width: number;
  onRetry: () => void;
  onOpen: (row: JsonObject) => void;
}) {
  useThemeColors();
  if (state.phase === 'error')
    return <InfoListError title="关联条目加载失败" onRetry={onRetry} />;
  if (state.hasLoaded && !state.rows.length)
    return <SourceState title="暂无关联条目" icon="accountTree" />;
  const count = width >= 840 ? 3 : width >= 560 ? 2 : 1,
    cardWidth = Math.max(0, (width - (count - 1) * 8) / count),
    inner = Math.max(0, cardWidth - 16),
    gap = Math.min(inner, 10),
    imageWidth = Math.max(
      0,
      Math.min(inner * 0.42, Math.min(inner - gap, 152)),
    ),
    loading = !state.hasLoaded || state.phase === 'loading';
  return (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        paddingVertical: 16,
      }}
    >
      {loading
        ? Array.from({ length: count }, (_, index) => (
            <SourceSkeleton key={index} width={cardWidth} height={108}>
              <SkeletonBone height={108} radius={14} />
            </SourceSkeleton>
          ))
        : state.rows.map((row, index) => (
            <Pressable
              key={`${row.id}-${index}`}
              accessibilityRole="button"
              onPress={() => onOpen(row)}
              style={({ pressed }) => ({
                width: cardWidth,
                height: 108,
                borderRadius: 14,
                overflow: 'hidden',
                backgroundColor: pressed ? colors.text + '14' : colors.surface,
                padding: 8,
                flexDirection: 'row',
              })}
            >
              <SourceNetworkImage
                uri={String(row.images?.large ?? '')}
                width={imageWidth}
                height={92}
              />
              <View
                style={{
                  marginLeft: gap,
                  flex: 1,
                  justifyContent: 'space-between',
                }}
              >
                <FlutterText
                  variant="titleSmall"
                  numberOfLines={2}
                  maxFontSizeMultiplier={1.1}
                  style={{ fontWeight: '600', color: colors.text }}
                >
                  {String(row.name_cn || row.name || '').trim()}
                </FlutterText>
                <FlutterText
                  variant="titleSmall"
                  numberOfLines={1}
                  maxFontSizeMultiplier={1.1}
                  style={{ fontWeight: '600', color: colors.primary }}
                >
                  {String(row.relation || '关联')}
                </FlutterText>
              </View>
            </Pressable>
          ))}
    </View>
  );
}

export function InfoListError({
  title,
  onRetry,
}: {
  title: string;
  onRetry: () => void;
}) {
  return (
    <SourceState
      icon="errorOutline"
      title={title}
      error
      message="请检查网络连接后重试。"
      actions={
        <SourceStateAction label="重试" icon="refresh" onPress={onRetry} />
      }
    />
  );
}
