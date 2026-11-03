import { memo, useEffect, useMemo, useRef, useState } from 'react';
import {
  BackHandler,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageOverlay } from '@/components/PageOverlay';
import { ScreenHeader } from '@/components/ScreenHeader';
import { FlutterText as Text } from '@/components/FlutterText';
import { SearchIconButton, SearchTextButton } from '@/components/SearchWidgets';
import { colors, useThemeColors } from '@/theme/colors';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useSettingsStore } from '@/stores/settings-store';
import { FlutterLabel } from '@/components/FlutterLabel';
import type { SourceSearchDateRange } from '@/utils/source-search';
import {
  searchCompactDate,
  searchDateErrors,
  searchDateHeader,
  searchDateKey,
  searchMonthLayout,
  searchMonthEdges,
  searchParseCompactDate,
  searchParseSourceIsoDate,
  searchSelectDate,
} from '@/utils/source-search-date';

const Month = memo(function Month({
  model,
  start,
  end,
  today,
  onSelect,
}: {
  model: ReturnType<typeof searchMonthLayout>;
  start: string | null;
  end: string | null;
  today: string;
  onSelect: (value: string) => void;
}) {
  useThemeColors();
  const { year, month, first, days, weeks } = model;
  return (
    <View style={{ height: model.height }}>
      <View
        style={{ height: 58, paddingHorizontal: 16, justifyContent: 'center' }}
      >
        <Text
          maxFontSizeMultiplier={1.3}
          variant="bodyMedium"
          style={{ color: colors.text }}
        >
          {year}年{month}月
        </Text>
      </View>
      {Array.from({ length: weeks }, (_, week) => (
        <View
          key={week}
          style={{
            height: 42,
            marginBottom: week === weeks - 1 ? 12 : 8,
            flexDirection: 'row',
            paddingHorizontal: 8,
          }}
        >
          {searchMonthEdges(model, week, start, end).leading ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                top: 0,
                width: 8,
                height: 42,
                backgroundColor: colors.secondaryContainer,
              }}
            />
          ) : null}
          {searchMonthEdges(model, week, start, end).trailing ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                right: 0,
                top: 0,
                width: 8,
                height: 42,
                backgroundColor: colors.secondaryContainer,
              }}
            />
          ) : null}
          {Array.from({ length: 7 }, (_, column) => {
            const day = week * 7 + column - first + 1;
            if (day < 1 || day > days)
              return <View key={column} style={{ flex: 1 }} />;
            const date = searchDateKey(year, month, day),
              selected = date === start || date === end,
              inRange =
                start !== null && end !== null && date > start && date < end;
            const highlight =
              start !== null &&
              end !== null &&
              start !== end &&
              date >= start &&
              date <= end;
            return (
              <Pressable
                key={column}
                accessibilityRole="button"
                accessibilityLabel={`${day}，${year}年${month}月${day}日${date === today ? '，今天' : ''}${date === start ? '，开始日期' : date === end ? '，结束日期' : ''}`}
                accessibilityState={{ selected }}
                onPress={() => onSelect(date)}
                style={{
                  flex: 1,
                  height: 42,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {highlight ? (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      top: 0,
                      bottom: 0,
                      left: date === start ? '50%' : 0,
                      right: date === end ? '50%' : 0,
                      backgroundColor: colors.secondaryContainer,
                    }}
                  />
                ) : null}
                <View
                  style={{
                    width: 42,
                    height: 42,
                    borderRadius: 21,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? colors.primary : 'transparent',
                    borderWidth: !selected && date === today ? 1 : 0,
                    borderColor: colors.primary,
                  }}
                >
                  <Text
                    maxFontSizeMultiplier={1.3}
                    variant="bodyMedium"
                    style={{
                      color: selected
                        ? colors.onPrimary
                        : date === today && !inRange
                          ? colors.primary
                          : colors.text,
                    }}
                  >
                    {String(day)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
});

/** Tree-local equivalent of Source showDateRangePicker: scrollable Gregorian
 * months1970..current+3, range restart/extend rules and validated input mode.
 * Native keyboard/focus, range-edge paint, route animation and Android haptics
 * still require direct Source comparison; no native presentation is used. */
export function SearchDateRangePicker({
  initial,
  onClose,
  onApply,
}: {
  initial: SourceSearchDateRange | null;
  onClose: () => void;
  onApply: (value: SourceSearchDateRange) => void;
}) {
  useThemeColors();
  const dimensions = useWindowDimensions(),
    safe = useSafeAreaInsets(),
    now = useRef(new Date()).current;
  const today = searchDateKey(
      now.getFullYear(),
      now.getMonth() + 1,
      now.getDate(),
    ),
    first = '1970-01-01',
    last = `${now.getFullYear() + 3}-12-31`;
  const initialRange = useRef<{
    start: string | null;
    end: string | null;
  } | null>(null);
  if (!initialRange.current) {
    const a = initial ? searchParseSourceIsoDate(initial.start) : null,
      b = initial ? searchParseSourceIsoDate(initial.end) : null;
    initialRange.current =
      a && b && a >= first && b <= last && a <= b
        ? { start: a, end: b }
        : { start: null, end: null };
  }
  const [start, setStart] = useState(initialRange.current.start),
    [end, setEnd] = useState(initialRange.current.end);
  const [mode, setMode] = useState<'calendar' | 'input'>('calendar'),
    [startText, setStartText] = useState(() => searchCompactDate(start)),
    [endText, setEndText] = useState(() => searchCompactDate(end)),
    [validate, setValidate] = useState(false),
    [divider, setDivider] = useState(false);
  const callbacks = useRef(onClose);
  callbacks.current = onClose;
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      callbacks.current();
      return true;
    });
    return () => back.remove();
  }, []);
  const landscape = dimensions.width > dimensions.height,
    calendarWidth = Math.min(dimensions.width, landscape ? 384 : 480);
  const months = useMemo(() => {
    let offset = 0;
    return Array.from(
      { length: (now.getFullYear() + 4 - 1970) * 12 },
      (_, i) => {
        const model = {
          ...searchMonthLayout(1970 + Math.floor(i / 12), (i % 12) + 1),
          offset,
        };
        offset += model.height;
        return model;
      },
    );
  }, [now]);
  const [initialMonth, setInitialMonth] = useState(start ?? today);
  const initialIndex = Math.max(
    0,
    Math.min(
      months.length - 1,
      (Number(initialMonth.slice(0, 4)) - 1970) * 12 +
        Number(initialMonth.slice(5, 7)) -
        1,
    ),
  );
  const header = searchDateHeader(start, end, now.getFullYear()),
    errors = searchDateErrors(startText, endText, first, last),
    ratio = Math.min(dimensions.fontScale, 1.3);
  const select = (date: string) => {
    const next = searchSelectDate(start, end, date);
    setStart(next.start);
    setEnd(next.end);
  };
  const toInput = () => {
    setStartText(searchCompactDate(start));
    setEndText(searchCompactDate(end));
    setValidate(false);
    setMode('input');
  };
  const toCalendar = () => {
    Keyboard.dismiss();
    const validStart = start && start >= first && start <= last ? start : null;
    if (!start || start < first || start > last) {
      setStart(null);
      setEnd(null);
    } else if (end && (end < start || end < first || end > last)) setEnd(null);
    setInitialMonth(validStart ?? today);
    setDivider(false);
    setMode('calendar');
  };
  const confirm = () => {
    if (mode === 'input') {
      setValidate(true);
      if (errors.startError || errors.endError) return;
      onApply({ start: errors.start!, end: errors.end! });
    } else if (start && end) onApply({ start, end });
  };
  const editButton = (
    <SearchIconButton
      label="切换到输入模式"
      icon="editOutline"
      onPress={toInput}
    />
  );
  return (
    <PageOverlay>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        accessibilityViewIsModal
        style={[
          StyleSheet.absoluteFill,
          {
            zIndex: 12000,
            elevation: 12000,
            backgroundColor:
              mode === 'calendar' ? colors.background : '#0000008a',
            justifyContent: 'center',
            alignItems: 'center',
          },
        ]}
      >
        {mode === 'calendar' ? (
          <View style={{ flex: 1, width: '100%', paddingBottom: safe.bottom }}>
            <ScreenHeader
              title=""
              showBack
              backIcon="closePlain"
              backColor={colors.textSecondary}
              backLabel="关闭"
              onBack={onClose}
              backgroundColor={colors.background}
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  {landscape ? editButton : null}
                  <SearchTextButton
                    maxFontSizeMultiplier={1.3}
                    label="保存"
                    foreground={colors.textSecondary}
                    disabled={!start || !end}
                    onPress={confirm}
                  />
                </View>
              }
              actionInset={8}
            />
            <View
              style={{
                height: 64,
                paddingLeft: dimensions.width < 360 ? 42 : 72,
                paddingRight: 8,
                flexDirection: 'row',
                alignItems: 'center',
              }}
            >
              <View style={{ flex: 1 }}>
                <Text
                  maxFontSizeMultiplier={1.3}
                  variant="titleSmall"
                  numberOfLines={1}
                  style={{ color: colors.textSecondary }}
                >
                  选择范围
                </Text>
                <Text
                  maxFontSizeMultiplier={1.3}
                  variant="titleLarge"
                  numberOfLines={1}
                  style={{ marginTop: 8, color: colors.textSecondary }}
                >
                  {header.start} – {header.end}
                </Text>
              </View>
              {!landscape ? editButton : null}
            </View>
            <View
              style={{
                height: 42,
                width: calendarWidth,
                paddingHorizontal: 8,
                alignSelf: 'center',
                flexDirection: 'row',
              }}
            >
              {['一', '二', '三', '四', '五', '六', '日'].map(day => (
                <View
                  key={day}
                  accessible={false}
                  style={{
                    flex: 1,
                    justifyContent: 'center',
                    alignItems: 'center',
                  }}
                >
                  <Text
                    maxFontSizeMultiplier={1.3}
                    variant="titleSmall"
                    style={{ color: colors.text }}
                  >
                    {day}
                  </Text>
                </View>
              ))}
            </View>
            {divider ? (
              <View style={{ height: 1, backgroundColor: colors.border }} />
            ) : null}
            <FlatList
              data={months}
              keyExtractor={m => `${m.year}-${m.month}`}
              initialScrollIndex={initialIndex}
              getItemLayout={(_, index) => ({
                length: months[index].height,
                offset: months[index].offset,
                index,
              })}
              style={{ width: calendarWidth, alignSelf: 'center', flex: 1 }}
              extraData={`${start}/${end}`}
              initialNumToRender={3}
              maxToRenderPerBatch={4}
              windowSize={5}
              onScroll={e =>
                setDivider(
                  e.nativeEvent.contentOffset.y > months[initialIndex].offset,
                )
              }
              scrollEventThrottle={16}
              renderItem={({ item }) => (
                <Month
                  model={item}
                  start={start}
                  end={end}
                  today={today}
                  onSelect={select}
                />
              )}
            />
          </View>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="关闭日期选择"
              onPress={onClose}
              style={StyleSheet.absoluteFill}
            />
            <View
              style={{
                width: Math.min(
                  dimensions.width - 32,
                  (landscape ? 496 : 328) * ratio,
                ),
                minHeight: Math.min(
                  dimensions.height - safe.top - safe.bottom - 48,
                  (landscape ? 164 : 270) * ratio,
                ),
                maxHeight: dimensions.height - safe.top - safe.bottom - 48,
                borderRadius: 28,
                overflow: 'hidden',
                backgroundColor: colors.surfaceElevated,
                flexDirection: landscape ? 'row' : 'column',
                paddingTop: 16,
              }}
            >
              <View
                style={{
                  paddingHorizontal: 24,
                  paddingBottom: 12,
                  flex: landscape ? 1 : undefined,
                }}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text
                    maxFontSizeMultiplier={1.3}
                    variant="labelLarge"
                    style={{ flex: 1, color: colors.textSecondary }}
                  >
                    选择范围
                  </Text>
                  <SearchIconButton
                    label="切换到日历模式"
                    icon="calendarTodayPlain"
                    onPress={toCalendar}
                  />
                </View>
                <Text
                  maxFontSizeMultiplier={1.3}
                  variant={landscape ? 'headlineSmall' : 'headlineLarge'}
                  numberOfLines={2}
                  style={{ color: colors.text }}
                >
                  {header.start} – {header.end}
                </Text>
              </View>
              <View style={{ flex: 1, justifyContent: 'space-between' }}>
                <View
                  style={{
                    paddingHorizontal: 24,
                    flexDirection: 'row',
                    gap: 8,
                    paddingTop: 8,
                    minHeight: 98,
                  }}
                >
                  {[0, 1].map(i => (
                    <DateInput
                      key={i}
                      label={i === 0 ? '开始日期' : '结束日期'}
                      value={i === 0 ? startText : endText}
                      autoFocus={i === 0}
                      error={
                        validate
                          ? i === 0
                            ? errors.startError
                            : errors.endError
                          : ''
                      }
                      onChangeText={v => {
                        if (i === 0) {
                          setStartText(v);
                          setStart(searchParseCompactDate(v));
                        } else {
                          setEndText(v);
                          setEnd(searchParseCompactDate(v));
                        }
                      }}
                    />
                  ))}
                </View>
                <View
                  style={{
                    minHeight: 52,
                    paddingHorizontal: 8,
                    flexDirection: 'row',
                    justifyContent: 'flex-end',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <SearchTextButton
                    maxFontSizeMultiplier={1.3}
                    label="取消"
                    onPress={onClose}
                  />
                  <SearchTextButton
                    maxFontSizeMultiplier={1.3}
                    label="确定"
                    onPress={confirm}
                  />
                </View>
              </View>
            </View>
          </>
        )}
      </KeyboardAvoidingView>
    </PageOverlay>
  );
}

/** Outlined InputDateRangePicker field: floating label/notch, MiSans values,
 * app keyboard brightness and Source's1.3text cap. */
function DateInput({
  label,
  value,
  error,
  autoFocus,
  onChangeText,
}: {
  label: string;
  value: string;
  error: string;
  autoFocus: boolean;
  onChangeText: (value: string) => void;
}) {
  const [focused, setFocused] = useState(false),
    [firstFocus, setFirstFocus] = useState(true);
  const system = useSettingsStore(s => s.settings.useSystemFont),
    keyboardAppearance = useKeyboardAppearance(),
    floating = focused || !!value;
  const foreground = error
    ? colors.danger
    : focused
      ? colors.primary
      : colors.textSecondary;
  return (
    <View style={{ flex: 1 }}>
      <View
        style={{
          minHeight: 56,
          borderWidth: focused ? 2 : 1,
          borderColor: error
            ? colors.danger
            : focused
              ? colors.primary
              : colors.outline,
          borderRadius: 4,
          paddingHorizontal: focused ? 11 : 12,
        }}
      >
        <TextInput
          autoFocus={autoFocus}
          selectTextOnFocus={autoFocus && firstFocus}
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          onFocus={() => {
            setFocused(true);
            setFirstFocus(false);
          }}
          onBlur={() => setFocused(false)}
          placeholder={focused ? 'yyyy/mm/dd' : undefined}
          placeholderTextColor={colors.textSecondary}
          keyboardType="numbers-and-punctuation"
          keyboardAppearance={keyboardAppearance}
          maxFontSizeMultiplier={1.3}
          style={{
            fontFamily: system ? undefined : 'MI_Sans_Regular',
            fontSize: 16,
            lineHeight: 24,
            letterSpacing: 0.5,
            color: colors.text,
            padding: 0,
            minHeight: focused ? 52 : 54,
            textAlignVertical: 'center',
          }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: floating ? 8 : 12,
            top: floating ? -9 : 15,
            paddingHorizontal: floating ? 4 : 0,
            backgroundColor: floating ? colors.surfaceElevated : 'transparent',
          }}
        >
          <FlutterLabel
            variant="bodyLarge"
            maxFontSizeMultiplier={1.3}
            style={{
              fontSize: floating ? 12 : 16,
              lineHeight: floating ? 18 : 24,
              letterSpacing: floating ? 0.375 : 0.5,
              color: foreground,
            }}
          >
            {label}
          </FlutterLabel>
        </View>
      </View>
      {error ? (
        <Text
          maxFontSizeMultiplier={1.3}
          variant="bodySmall"
          style={{ color: colors.danger, paddingHorizontal: 12, marginTop: 4 }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}
