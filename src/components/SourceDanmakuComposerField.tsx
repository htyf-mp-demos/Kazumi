import {
  forwardRef,
  useCallback,
  useLayoutEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import {
  Pressable,
  TextInput,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { FlutterLabel } from './FlutterLabel';
import { useThemeColors } from '@/theme/colors';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
export type SourceComposerFieldHandle = {
  blur: () => void;
  contains: (event: GestureResponderEvent) => boolean;
};
/** Original mobile33pt composer group: send belongs to the same outside-tap
 * group as input. Measurements are window logical points, including transforms.
 * Native IME/selection toolbar, small bounds and glyph metrics need acceptance. */
export const SourceDanmakuComposerField = forwardRef<
  SourceComposerFieldHandle,
  {
    value: string;
    onChange: (value: string) => void;
    onFocus: () => void;
    onBlur: () => void;
    onSubmit: (value: string) => void;
    layoutRevision: number;
  }
>(function SourceDanmakuComposerField(
  { value, onChange, onFocus, onBlur, onSubmit, layoutRevision },
  ref,
) {
  const palette = useThemeColors(),
    system = useSourceSystemFont(),
    keyboard = useKeyboardAppearance(),
    group = useRef<View>(null),
    field = useRef<TextInput>(null),
    bounds = useRef<{
      x: number;
      y: number;
      width: number;
      height: number;
    } | null>(null),
    request = useRef({ id: 0, alive: true }).current;
  const latestText = useRef(value);
  useLayoutEffect(() => {
    latestText.current = value;
  }, [value]);
  const measure = useCallback(() => {
    const id = ++request.id;
    bounds.current = null;
    group.current?.measureInWindow((x, y, width, height) => {
      if (request.alive && request.id === id &&
          [x, y, width, height].every(Number.isFinite) && width > 0 && height > 0)
        bounds.current = { x, y, width, height };
    });
  }, [request]);
  useLayoutEffect(() => {
    request.alive = true;
    return () => {
      request.alive = false;
      request.id++;
      bounds.current = null;
    };
  }, [request]);
  useLayoutEffect(() => {
    measure();
  }, [layoutRevision, measure]);
  useImperativeHandle(
    ref,
    () => ({
      blur: () => field.current?.blur(),
      contains: event => {
        const b = bounds.current;
        const { pageX: x, pageY: y } = event.nativeEvent;
        if (!b || !Number.isFinite(x) || !Number.isFinite(y)) return true;
        return (
          x >= b.x && x <= b.x + b.width && y >= b.y && y <= b.y + b.height
        );
      },
    }),
    [],
  );
  return (
    <View style={{ flex: 1, maxHeight: 33, paddingHorizontal: 8 }}>
      <View
        ref={group}
        collapsable={false}
        onLayout={measure}
        style={{
          height: 33,
          borderRadius: 20,
          backgroundColor: 'rgba(255,255,255,0.3803921568627451)',
          flexDirection: 'row',
          alignItems: 'center',
        }}
      >
        <TextInput
          ref={field}
          accessibilityLabel="发个友善的弹幕见证当下"
          placeholder="发个友善的弹幕见证当下"
          placeholderTextColor="rgba(255,255,255,0.6)"
          autoCapitalize="none"
          value={value}
          onChangeText={value => {
            if (!request.alive) return;
            latestText.current = value;
            onChange(value);
          }}
          onFocus={() => {
            if (!request.alive) return;
            measure();
            onFocus();
          }}
          onBlur={() => {
            if (request.alive) onBlur();
          }}
          onSubmitEditing={event => {
            if (request.alive) onSubmit(event.nativeEvent.text);
          }}
          submitBehavior="submit"
          keyboardAppearance={keyboard}
          style={{
            flex: 1,
            minWidth: 0,
            height: 33,
            paddingHorizontal: 12,
            paddingVertical: 8,
            textAlignVertical: 'center',
            color: '#fff',
            fontSize: 13,
            fontFamily: system ? undefined : 'MI_Sans_Regular',
            includeFontPadding: false,
          }}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="发送"
          onPress={() => {
            if (request.alive) onSubmit(latestText.current);
          }}
          style={({ pressed }) => ({
            height: 33,
            minWidth: 64,
            paddingHorizontal: 12,
            borderRadius: 20,
            justifyContent: 'center',
            alignItems: 'center',
            backgroundColor: pressed
              ? palette.primaryPressed
              : palette.primarySoft,
          })}
        >
          <FlutterLabel
            variant="labelLarge"
            style={{ color: palette.onPrimaryContainer }}
          >
            发送
          </FlutterLabel>
        </Pressable>
      </View>
    </View>
  );
});
