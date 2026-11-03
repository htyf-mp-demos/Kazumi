import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { FlutterText } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { MaterialButton, TreeDialog } from '@/components/MaterialUi';
import { useSettingsStore } from '@/stores/settings-store';
import { colors, useThemeColors } from '@/theme/colors';

export function SourceKeywordDialog({
  sourceName,
  initialKeyword,
  onSubmit,
  onClose,
}: {
  sourceName: string;
  initialKeyword: string;
  onSubmit: (keyword: string) => void;
  onClose: () => void;
}) {
  useThemeColors();
  const [keyword, setKeyword] = useState(initialKeyword),
    [focused, setFocused] = useState(false);
  const useSystemFont = useSettingsStore(state => state.settings.useSystemFont);
  const submit = () => {
    const value = keyword.trim();
    if (value) onSubmit(value);
  };
  return (
    <TreeDialog
      visible
      title="修改检索词"
      inset={40}
      onClose={onClose}
      standardActions
      sourceActionsPadding
      actions={
        <>
          <MaterialButton
            kind="text"
            label="取消"
            foregroundColor={colors.outline}
            onPress={onClose}
          />
          <MaterialButton kind="text" label="检索" onPress={submit} />
        </>
      }
    >
      <View>
        <View
          style={{
            minHeight: 56,
            borderRadius: 4,
            borderWidth: focused ? 2 : 1,
            borderColor: focused ? colors.primary : colors.outline,
          }}
        >
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              zIndex: 1,
              top: -10,
              left: 10,
              paddingHorizontal: 4,
              backgroundColor: colors.surfaceElevated,
            }}
          >
            <FlutterText
              variant="bodySmall"
              style={{ color: focused ? colors.primary : colors.textSecondary }}
            >
              检索关键词
            </FlutterText>
          </View>
          <TextInput
            autoFocus
            accessibilityLabel="检索关键词"
            value={keyword}
            onChangeText={setKeyword}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            selectionColor={colors.primary}
            cursorColor={colors.primary}
            returnKeyType="search"
            onSubmitEditing={submit}
            submitBehavior="submit"
            style={{
              minHeight: focused ? 52 : 54,
              paddingHorizontal: focused ? 14 : 15,
              paddingTop: 15,
              paddingBottom: 17,
              fontSize: 16,
              letterSpacing: 0.5,
              fontFamily: useSystemFont ? undefined : 'MI_Sans_Regular',
              color: colors.text,
            }}
          />
        </View>
        <FlutterText
          variant="bodySmall"
          style={{
            paddingHorizontal: 16,
            marginTop: 4,
            color: colors.textSecondary,
          }}
        >
          仅检索来源：{sourceName}
        </FlutterText>
      </View>
    </TreeDialog>
  );
}
export function SourceAliasDialog({
  sourceName,
  aliases,
  onSelect,
  onDelete,
  onClose,
}: {
  sourceName: string;
  aliases: string[];
  onSelect: (alias: string) => void;
  onDelete: (index: number) => void;
  onClose: () => void;
}) {
  useThemeColors();
  const [deleting, setDeleting] = useState<number | null>(null);
  return (
    <>
      <TreeDialog
        visible
        title="别名检索"
        simple
        inset={40}
        dialogWidth={560}
        maximumWidth={560}
        onClose={onClose}
      >
        <FlutterText
          variant="bodyMedium"
          style={{
            marginTop: -4,
            marginBottom: 12,
            color: colors.textSecondary,
          }}
        >
          仅检索来源：{sourceName}
        </FlutterText>
        <View style={{ marginHorizontal: -24, marginBottom: -16 }}>
          {aliases.map((alias, index) => (
            <View
              key={`${alias}-${index}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                minHeight: 56,
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={alias}
                onPress={() => onSelect(alias)}
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 56,
                  paddingLeft: 16,
                  paddingVertical: 8,
                  justifyContent: 'center',
                  backgroundColor: pressed ? colors.text + '14' : 'transparent',
                })}
              >
                <FlutterText variant="bodyLarge" style={{ color: colors.text }}>
                  {alias}
                </FlutterText>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`删除别名 ${alias}`}
                onPress={() => setDeleting(index)}
                style={({ pressed }) => ({
                  width: 48,
                  height: 48,
                  borderRadius: 24,
                  marginRight: 24,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: pressed ? colors.text + '14' : 'transparent',
                })}
              >
                <AppIcon name="deleteSolid" size={24} />
              </Pressable>
            </View>
          ))}
        </View>
      </TreeDialog>
      {deleting !== null ? (
        <TreeDialog
          visible
          title="删除确认"
          inset={40}
          onClose={() => setDeleting(null)}
          standardActions
          actions={
            <>
              <MaterialButton
                kind="text"
                label="取消"
                foregroundColor={colors.outline}
                onPress={() => setDeleting(null)}
              />
              <MaterialButton
                kind="text"
                label="确认"
                onPress={() => {
                  onDelete(deleting);
                  setDeleting(null);
                }}
              />
            </>
          }
        >
          <FlutterText variant="bodyMedium">
            删除后无法恢复，确认要永久删除这个别名吗？
          </FlutterText>
        </TreeDialog>
      ) : null}
    </>
  );
}
