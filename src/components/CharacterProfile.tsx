import type { PropsWithChildren } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import { FlutterText } from '@/components/FlutterText';
import { FlutterLabel } from '@/components/FlutterLabel';
import { AppIcon } from '@/components/AppIcon';
import { SourceNetworkImage } from '@/components/SourceNetworkImage';
import { SourceState } from '@/components/SourceState';
import {
  characterProfileFields,
  type CharacterDetails,
} from '@/services/character-details';
import { colors, useThemeColors } from '@/theme/colors';

export function CharacterProfile({
  character,
  name: tappedName,
  relation: inputRelation,
  actors,
  width,
  onImage,
}: {
  character: CharacterDetails;
  name: string;
  relation?: string;
  actors: string[];
  width: number;
  onImage: (uri: string) => void;
}) {
  useThemeColors();
  const screen = useWindowDimensions(),
    compact = 14 * screen.fontScale <= 20,
    side = width >= 480 && compact,
    portraitWidth = side ? width * 0.4 : width,
    portraitHeight = side
      ? Math.min(400, Math.max(240, screen.height * 0.42))
      : Math.min(300, Math.max(200, screen.height * 0.3)),
    profileWidth = side ? width - portraitWidth - 16 : width,
    quickColumns = profileWidth - 32 >= 240 && compact ? 2 : 1;
  const { fields, quick, more } = characterProfileFields(character),
    originalName = character.name || tappedName.trim(),
    name = character.nameCn || tappedName.trim() || originalName || '人物',
    relation = inputRelation?.trim() ?? '';
  const profile = (
    <View style={{ width: profileWidth }}>
      <View
        style={{
          backgroundColor: colors.surface,
          borderRadius: 24,
          padding: 20,
          overflow: 'hidden',
        }}
      >
        {relation && relation !== '未知' ? (
          <View
            style={{
              alignSelf: 'flex-start',
              backgroundColor: colors.secondaryContainer,
              borderRadius: 999,
              paddingHorizontal: 12,
              paddingVertical: 6,
              marginBottom: 12,
            }}
          >
            <FlutterLabel
              variant="labelLarge"
              style={{ color: colors.onSecondaryContainer }}
            >
              {relation}
            </FlutterLabel>
          </View>
        ) : null}
        <FlutterText
          selectable
          variant="headlineSmall"
          style={{ fontWeight: '700', color: colors.text }}
        >
          {name}
        </FlutterText>
        {originalName && originalName !== name ? (
          <FlutterText
            selectable
            variant="bodyMedium"
            style={{ color: colors.textSecondary, marginTop: 8 }}
          >
            {originalName}
          </FlutterText>
        ) : null}
        {actors.length ? (
          <View style={{ marginTop: 20 }}>
            <CharacterInfoField label="配音" value={actors.join(' / ')} />
          </View>
        ) : null}
      </View>
      {quick.length ? (
        <View style={{ marginTop: 16 }}>
          <CharacterSection title="基本资料">
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
              {quick.map((field, index) => (
                <View
                  key={index}
                  style={{
                    width:
                      (profileWidth - 32 - 16 * (quickColumns - 1)) /
                      quickColumns,
                  }}
                >
                  <CharacterInfoField label={field.key} value={field.value} />
                </View>
              ))}
            </View>
          </CharacterSection>
        </View>
      ) : null}
    </View>
  );
  const portrait = character.image ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="查看人物原图"
      onPress={() => onImage(character.image)}
      style={{
        width: portraitWidth,
        borderRadius: 28,
        overflow: 'hidden',
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ paddingHorizontal: 12, paddingTop: 12 }}>
        <SourceNetworkImage
          uri={character.image}
          width={portraitWidth - 24}
          height={portraitHeight}
          fit="contain"
        />
      </View>
      <View
        style={{
          padding: 16,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        }}
      >
        <AppIcon name="zoomIn" size={20} color={colors.primary} />
        <FlutterLabel variant="labelLarge" style={{ color: colors.primary }}>
          查看原图
        </FlutterLabel>
      </View>
    </Pressable>
  ) : (
    <View
      style={{
        width: portraitWidth,
        height: 160,
        borderRadius: 24,
        backgroundColor: colors.surface,
        justifyContent: 'center',
        overflow: 'hidden',
      }}
    >
      <SourceState compact title="暂无人物图片" icon="personOutline" />
    </View>
  );
  return (
    <View>
      <View
        style={{
          flexDirection: side ? 'row' : 'column',
          gap: 16,
          alignItems: 'flex-start',
        }}
      >
        {portrait}
        {profile}
      </View>
      {character.summary ? (
        <View style={{ marginTop: 24 }}>
          <CharacterSection title="人物简介">
            <FlutterText
              selectable
              variant="bodyLarge"
              style={{ color: colors.text, lineHeight: 16 * 1.65 }}
            >
              {character.summary}
            </FlutterText>
          </CharacterSection>
        </View>
      ) : null}
      {more.length ? (
        <View style={{ marginTop: 24 }}>
          <CharacterSection title="更多资料" group>
            {more.map((field, index) => (
              <View
                key={index}
                style={{
                  padding: 16,
                  backgroundColor: colors.surface,
                  borderTopLeftRadius: index ? 4 : 24,
                  borderTopRightRadius: index ? 4 : 24,
                  borderBottomLeftRadius: index === more.length - 1 ? 24 : 4,
                  borderBottomRightRadius: index === more.length - 1 ? 24 : 4,
                  marginTop: index ? 4 : 0,
                  overflow: 'hidden',
                }}
              >
                <CharacterInfoField label={field.key} value={field.value} />
              </View>
            ))}
          </CharacterSection>
        </View>
      ) : null}
      {character.unstructuredInfo ? (
        <View style={{ marginTop: 24 }}>
          <CharacterSection title="人物资料">
            <FlutterText
              selectable
              variant="bodyMedium"
              style={{ color: colors.text, lineHeight: 14 * 1.6 }}
            >
              {character.unstructuredInfo}
            </FlutterText>
          </CharacterSection>
        </View>
      ) : null}
      {!fields.length && !character.unstructuredInfo && !character.summary ? (
        <View
          style={{
            marginTop: 24,
            borderRadius: 24,
            overflow: 'hidden',
            backgroundColor: colors.surface,
          }}
        >
          <SourceState compact title="暂无人物资料" icon="personOutline" />
        </View>
      ) : null}
    </View>
  );
}
function CharacterInfoField({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View>
      <FlutterText variant="labelLarge" style={{ color: colors.textSecondary }}>
        {label}
      </FlutterText>
      <FlutterText
        selectable
        variant="bodyLarge"
        style={{ color: colors.text, marginTop: 4, lineHeight: 24 }}
      >
        {value}
      </FlutterText>
    </View>
  );
}
function CharacterSection({
  title,
  children,
  group,
}: PropsWithChildren<{ title: string; group?: boolean }>) {
  return (
    <View>
      <FlutterText
        variant="titleSmall"
        accessibilityRole="header"
        style={{
          paddingHorizontal: 16,
          marginBottom: 8,
          color: colors.primary,
          fontWeight: '600',
        }}
      >
        {title}
      </FlutterText>
      {group ? (
        children
      ) : (
        <View
          style={{
            padding: 16,
            backgroundColor: colors.surface,
            borderRadius: 24,
            overflow: 'hidden',
          }}
        >
          {children}
        </View>
      )}
    </View>
  );
}
