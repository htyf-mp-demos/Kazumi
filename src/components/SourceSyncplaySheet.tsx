import { isSourceDockedKeyboard } from '@/utils/source-keyboard-inset';
import { SOURCE_SPLIT_ROW_GAP } from '@/utils/source-split-row';
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import {
  Dimensions,
  I18nManager,
  Keyboard,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  StyleSheet,
  View,
  useWindowDimensions,
  type KeyboardEvent,
} from 'react-native';
import jssdk from '@htyf-mp/js-sdk';
import { AppIcon, type AppIconName } from './AppIcon';
import { SourceIconButton } from './SourceIconButton';
import { FlutterText } from './FlutterText';
import { FlutterLoadingIndicator } from './FlutterLoadingIndicator';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import { SourceOutlinedField } from './SourceOutlinedField';
import { SourceSyncplayButton } from './SourceSyncplayButton';
import { SourceSyncplayTile } from './SourceSyncplayTile';
import {
  useSourceDialogAction, useSourceDialogOwnership, useSourceDialogRoute,
} from './SourceDialogRouteContext';
import { useSourceInkRipple } from './SourceInkRipple';
import { type RuleDialogAction } from './SourceRuleDialog';
import { SourceSyncplayUiController } from '@/services/source-syncplay-ui-controller';
import { sourceDialogRoutes } from '@/services/source-dialog-routes';
import { useSettingsStore } from '@/stores/settings-store';
import { useThemeColors } from '@/theme/colors';
import { sourceTrim } from '@/utils/source-string';
import { filterSourceSkipDigits } from '@/utils/source-player-panel';
import {
  generateSourceSyncplayRoom,
  generateSourceSyncplayUsername,
  parseSourceSyncplayEndpoint,
  sourceSyncplayRoomError,
  sourceSyncplayUsernameError,
  SOURCE_SYNCPLAY_CUSTOM_ENDPOINT,
  SOURCE_SYNCPLAY_OFFICIAL_ENDPOINTS,
  SourceSyncplayCopy,
} from '@/utils/source-syncplay-ui';
import { useKeyboardAppearance } from '@/hooks/useKeyboardAppearance';
import { useSourceTileHighlight } from './SourceRuleOption';
import Motion from 'react-native-reanimated';
import { log } from '@/services/logger';
import { measureRuleFieldText } from '@/services/source-rule-field-text';
import { useSourceSystemFont } from '@/hooks/useSourceSystemFont';
type Destination = 'create' | 'join' | 'server';
const animation = {
  forwardMs: 250,
  reverseMs: 200,
  zeroWhenReduced: true,
  nativeExit: false,
};
export async function showSourceSyncplaySheet(
  controller: SourceSyncplayUiController,
  isCurrent: () => boolean,
) {
  const destination = await sourceDialogRoutes.show<Destination>(
    handle => (
      <SourceSyncplayHomeSheet
        controller={controller}
        onClose={value => handle.dismiss(value)}
      />
    ),
    undefined,
    undefined,
    animation,
  );
  if (!destination || !isCurrent()) return;
  await sourceDialogRoutes.show(
    handle =>
      destination === 'server' ? (
        <SourceSyncplayServerSheet onClose={() => handle.dismiss()} />
      ) : (
        <SourceSyncplayRoomSheet
          isCreate={destination === 'create'}
          controller={controller}
          onClose={() => handle.dismiss()}
        />
      ),
    undefined,
    undefined,
    animation,
  );
}
/** MediaQuery.viewInsets boundary. Native window resize/floating keyboards and
 * physical focus/IME still need same-device acceptance. No hidden key listener. */
function useSyncplayKeyboardInset() {
  const window = useWindowDimensions(),
    [frame, setFrame] = useState(() => Keyboard.metrics?.() ?? null),
    root = useRef<View>(null),
    measurement = useRef({ revision: 0 }).current;
  const viewport = `${window.width}:${window.height}`;
  const [measured, setMeasured] = useState({ viewport: '', bottom: 0 });
  const bottom = measured.viewport === viewport ? measured.bottom : window.height;
  const sample = useCallback(() => {
    const revision = ++measurement.revision;
    root.current?.measureInWindow((_x, y, _w, height) => {
      if (revision === measurement.revision && height > 0) {
        const bottom = y + height;
        setMeasured(previous =>
          previous.viewport === viewport && previous.bottom === bottom
            ? previous
            : { viewport, bottom },
        );
      }
    });
  }, [measurement, viewport]);
  useLayoutEffect(() => {
    const pending = frame ? requestAnimationFrame(sample) : undefined;
    return () => {
      measurement.revision++;
      if (pending !== undefined) cancelAnimationFrame(pending);
    };
  }, [frame, measurement, sample]);
  useEffect(() => {
    const update = (event: KeyboardEvent) => {
      measurement.revision++;
      setFrame(event.endCoordinates);
    };
    const hide = () => {
      measurement.revision++;
      setFrame(null);
    };
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', update),
      Keyboard.addListener('keyboardWillChangeFrame', update),
      Keyboard.addListener('keyboardDidHide', hide),
      Keyboard.addListener('keyboardWillHide', hide),
    ];
    return () => subscriptions.forEach(subscription => subscription.remove());
  }, [measurement]);
  const docked = isSourceDockedKeyboard(
    frame, window, Dimensions.get('screen').height, Platform.OS === 'ios',
  );
  return {
    root,
    sample,
    inset: docked && frame ? Math.max(0, bottom - frame.screenY) : 0,
  };
}
function Sheet({
  title,
  description,
  primary,
  showCancel = false,
  revealFocusedEnd = false,
  onClose,
  children,
}: {
  title: string;
  description?: string;
  primary?: RuleDialogAction;
  showCancel?: boolean;
  revealFocusedEnd?: boolean;
  onClose: () => void;
  children: (compact: boolean) => ReactNode;
}) {
  const p = useThemeColors(),
    window = useWindowDimensions(),
    route = useSourceDialogRoute(),
    dismiss = useSourceDialogAction(onClose),
    keyboard = useSyncplayKeyboardInset(),
    scroll = useRef<ScrollView>(null),
    compact =
      window.width > window.height &&
      Math.min(window.width, window.height) < 600;
  const invokePrimary = useSourceDialogAction((action: () => void) => action());
  // Leave room for an outlined field's floating label inside the scroll clip.
  const labelClearance = Math.ceil(8 * window.fontScale);
  const primaryAction = primary && {
    ...primary,
    onPress: () => invokePrimary(primary.onPress),
  };
  useLayoutEffect(
    () =>
      route?.id === undefined
        ? undefined
        : sourceDialogRoutes.setClose(route.id, dismiss),
    [route?.id, dismiss],
  );
  const shouldRevealFocusedEnd =
    revealFocusedEnd && keyboard.inset > 0 && (route?.isCurrent ?? true);
  const revealEnd = useCallback(() => {
    if (shouldRevealFocusedEnd)
      scroll.current?.scrollToEnd({ animated: false });
  }, [shouldRevealFocusedEnd]);
  useEffect(() => {
    if (!shouldRevealFocusedEnd) return;
    const frame = requestAnimationFrame(revealEnd);
    return () => cancelAnimationFrame(frame);
  }, [shouldRevealFocusedEnd, revealEnd, keyboard.inset]);
  return (
    <SourceRouteBottomSheet
      expanded={false}
      heightFactor={0.8}
      compactLandscapeHeightFactor={0.95}
      onClose={dismiss}
    >
      <View
        ref={keyboard.root}
        collapsable={false}
        onLayout={keyboard.sample}
        style={{ flexShrink: 1, paddingBottom: keyboard.inset }}
      >
        <View
          style={{
            paddingHorizontal: 24,
            paddingBottom: Math.max(0, (compact ? 8 : 16) - labelClearance),
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <FlutterText
              variant="titleLarge"
              accessibilityRole="header"
              style={{ flex: 1, color: p.text, fontWeight: '700' }}
            >
              {title}
            </FlutterText>
            <View
              style={{
                marginLeft: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}
            >
              {compact && primaryAction ? (
                <SourceSyncplayButton action={primaryAction} />
              ) : null}
              <SourceIconButton
                label="关闭"
                icon="close"
                onPress={dismiss}
              />
            </View>
          </View>
          {description && !(compact && keyboard.inset > 0) ? (
            <FlutterText
              variant="bodyMedium"
              style={{ marginTop: 4, color: p.textSecondary }}
            >
              {description}
            </FlutterText>
          ) : null}
        </View>
        <ScrollView
          ref={scroll}
          onLayout={revealEnd}
          style={{ flexShrink: 1 }}
          contentContainerStyle={{
            paddingHorizontal: 24,
            paddingTop: labelClearance,
          }}
          keyboardShouldPersistTaps="handled"
        >
          {children(compact)}
        </ScrollView>
        {compact ? (
          <View style={{ height: 12 }} />
        ) : showCancel || primaryAction ? (
          <View
            style={{
              paddingHorizontal: 24,
              paddingTop: 16,
              paddingBottom: 24,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            {showCancel ? (
              <SourceSyncplayButton
                action={{ label: '取消', kind: 'text', onPress: dismiss }}
              />
            ) : null}
            <View style={{ flex: 1 }} />
            {primaryAction ? <SourceSyncplayButton action={primaryAction} /> : null}
          </View>
        ) : (
          <View style={{ height: 24 }} />
        )}
      </View>
    </SourceRouteBottomSheet>
  );
}
function Tonal({
  children,
  style,
}: {
  children: ReactNode;
  style?: import('react-native').StyleProp<import('react-native').ViewStyle>;
}) {
  const p = useThemeColors();
  return (
    <View
      style={[
        { borderRadius: 24, overflow: 'hidden', backgroundColor: p.surface },
        style,
      ]}
    >
      {children}
    </View>
  );
}
function CopyButton({ value }: { value: string }) {
  const [, refresh] = useReducer(n => n + 1, 0),
    model = useRef<SourceSyncplayCopy | null>(null),
    currentValue = useRef(value);
  currentValue.current = value;
  if (!model.current)
    model.current = new SourceSyncplayCopy(
      value,
      text =>
        jssdk
          .setClipboardString(text)
          .catch(error => log(String(error), 'error')),
      refresh,
    );
  model.current.update(value);
  useLayoutEffect(() => {
    if (model.current?.isDisposed) {
      model.current = new SourceSyncplayCopy(
        currentValue.current,
        text =>
          jssdk
            .setClipboardString(text)
            .catch(error => log(String(error), 'error')),
        refresh,
      );
      refresh();
    }
    const owner = model.current;
    return () => owner?.dispose();
  }, []);
  const copy = useSourceDialogAction(() => model.current?.copy());
  return (
    <SourceIconButton
      foregroundRole="text"
      label={model.current.copied ? '已复制' : '复制'}
      icon={model.current.copied ? 'check' : 'copyRounded'}
      onPress={copy}
    />
  );
}
export function SourceSyncplayRoomNumberCard({
  room,
  label,
  refresh,
}: {
  room: string;
  label: string;
  refresh?: () => void;
}) {
  const p = useThemeColors();
  const regenerate = useSourceDialogAction(() => refresh?.());
  return (
    <Tonal
      style={{
        paddingLeft: 20,
        paddingRight: 8,
        paddingVertical: 14,
        flexDirection: 'row',
        alignItems: 'center',
      }}
    >
      <View style={{ flex: 1 }}>
        <FlutterText variant="labelMedium" style={{ color: p.text + 'bf' }}>
          {label}
        </FlutterText>
        <RoomNumber room={room} />
      </View>
      {refresh ? (
        <SourceIconButton
          label="重新生成"
          icon="refresh"
          foregroundRole="text"
          onPress={regenerate}
        />
      ) : null}
      <CopyButton value={room} />
    </Tonal>
  );
}
/** FittedBox.scaleDown scales the complete paragraph, including letter spacing.
 * System-font measurement is native; glyph/constraint/frame parity is pending. */
function RoomNumber({ room }: { room: string }) {
  const p = useThemeColors(),
    { fontScale } = useWindowDimensions(),
    system = useSourceSystemFont();
  const [available, setAvailable] = useState(0),
    [native, setNative] = useState({ key: '', width: 0, height: 0 });
  const key = `${room}:${fontScale}:${system}`;
  const shaped = system
    ? undefined
    : measureRuleFieldText(
        room,
        100000,
        24 * fontScale,
        32 / 24,
        4 * fontScale,
        undefined,
        700,
      );
  const valid = native.key === key;
  const width =
      shaped?.width ?? (valid ? native.width : room.length * 28 * fontScale),
    height = shaped?.height ?? (valid ? native.height : 32 * fontScale),
    scale = width > 0 && available > 0 ? Math.min(1, available / width) : 1;
  return (
    <View
      onLayout={e => setAvailable(e.nativeEvent.layout.width)}
      style={{ marginTop: 2, height: height * scale, overflow: 'hidden' }}
    >
      <View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width,
          height,
          transformOrigin: [0, 0, 0],
          transform: [{ scale }],
        }}
      >
        <FlutterText
          variant="headlineSmall"
          numberOfLines={1}
          style={{
            width,
            height,
            color: p.text,
            fontWeight: '700',
            letterSpacing: 4,
          }}
        >
          {room}
        </FlutterText>
      </View>
      {/* Bundled fonts are measured without allocating a native drawing surface. */}
      {!shaped ? (
        <FlutterText
          variant="headlineSmall"
          accessible={false}
          pointerEvents="none"
          numberOfLines={1}
          style={{
            position: 'absolute',
            opacity: 0,
            width: 1024,
            fontWeight: '700',
            letterSpacing: 4,
          }}
          onTextLayout={e => {
            const line = e.nativeEvent.lines[0];
            if (line)
              setNative(old =>
                old.key === key &&
                old.width === line.width &&
                old.height === line.height
                  ? old
                  : { key, width: line.width, height: line.height },
              );
          }}
        >
          {room}
        </FlutterText>
      ) : null}
    </View>
  );
}
function Choice({
  icon,
  title,
  onPress,
}: {
  icon: AppIconName;
  title: string;
  onPress: () => void;
}) {
  const p = useThemeColors(),
    ink = useSourceInkRipple(),
    dark = useKeyboardAppearance() === 'dark',
    [down, setDown] = useState(false),
    [hover, setHover] = useState(false),
    [focus, setFocus] = useState(false),
    size = useRef<[number, number]>([0, 0]);
  const pressed = useSourceTileHighlight(
      down,
      dark ? 64 : 102,
      200,
      dark ? '#cccccc' : '#bcbcbc',
    ),
    hovered = useSourceTileHighlight(
      hover,
      10,
      50,
      dark ? '#ffffff' : '#000000',
    ),
    focused = useSourceTileHighlight(
      focus,
      31,
      50,
      dark ? '#ffffff' : '#000000',
    );
  return (
    <Tonal style={{ flex: 1 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        onPress={onPress}
        onLayout={e => {
          size.current = [
            e.nativeEvent.layout.width,
            e.nativeEvent.layout.height,
          ];
          ink.resize(size.current);
        }}
        onPressIn={e => {
          setDown(true);
          ink.begin(
            [e.nativeEvent.locationX ?? 20, e.nativeEvent.locationY ?? 20],
            size.current,
            dark ? '#cccccc' : '#c8c8c8',
            dark ? 64 : 102,
          );
        }}
        onPressOut={() => {
          setDown(false);
          ink.confirm();
        }}
        onHoverIn={() => setHover(true)}
        onHoverOut={() => setHover(false)}
        onFocus={() => setFocus(true)}
        onBlur={() => setFocus(false)}
        style={{ padding: 20, flexGrow: 1 }}
      >
        <AppIcon name={icon} size={28} color={p.primary} />
        <FlutterText
          variant="titleMedium"
          style={{ marginTop: 20, color: p.text }}
        >
          {title}
        </FlutterText>
        <Motion.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, pressed]}
        />
        <Motion.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, hovered]}
        />
        <Motion.View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, focused]}
        />
        {ink.layer}
      </Pressable>
    </Tonal>
  );
}
export function SourceSyncplayHomeSheet({
  controller,
  onClose,
}: {
  controller: SourceSyncplayUiController;
  onClose: (value?: Destination) => void;
}) {
  const dismiss = useSourceDialogAction(onClose);
  const p = useThemeColors(),
    state = useSyncExternalStore(controller.subscribe, controller.getSnapshot),
    endpoint = useSettingsStore(s => s.settings.syncPlayEndPoint),
    connecting = state.hasSession && state.room === '';
  const primary: RuleDialogAction | undefined = state.hasSession
    ? {
        label: connecting ? '取消连接' : '断开连接',
        icon: 'logoutRounded',
        backgroundColor: p.errorContainer,
        foregroundColor: p.onErrorContainer,
        onPress: () => {
          void controller
            .exitRoom()
            .catch(error => log(String(error), 'error'));
        },
      }
    : undefined;
  return (
    <Sheet
      title="一起看"
      primary={primary}
      onClose={dismiss}
    >
      {() =>
        state.room !== '' ? (
          <View>
            <SourceSyncplayRoomNumberCard room={state.room} label="当前房间" />
            <Tonal style={{ marginTop: 12 }}>
              <Info
                icon="networkPingRounded"
                label="网络延迟"
                value={`${state.rtt} ms`}
              />
              <View
                style={{ height: 1, marginLeft: 56, backgroundColor: p.border }}
              />
              <Info icon="dnsOutlined" label="同步服务器" value={endpoint} />
            </Tonal>
          </View>
        ) : connecting ? (
          <Tonal
            style={{
              padding: 16,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 16,
            }}
          >
            <FlutterLoadingIndicator size={22} />
            <View style={{ flex: 1 }}>
              <FlutterText
                variant="bodyMedium"
                style={{ color: p.text, fontWeight: '600' }}
              >
                正在连接
              </FlutterText>
              <FlutterText
                variant="bodySmall"
                numberOfLines={1}
                style={{ marginTop: 2, color: p.textSecondary }}
              >
                {endpoint}
              </FlutterText>
            </View>
          </Tonal>
        ) : (
          <View>
            <View
              style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}
            >
              <Choice
                icon="addCircle"
                title="创建房间"
                onPress={() => dismiss('create')}
              />
              <Choice
                icon="loginRounded"
                title="加入房间"
                onPress={() => dismiss('join')}
              />
            </View>
            <View style={{ marginTop: 16 }}>
              <SourceSyncplayTile
                title="同步服务器"
                subtitle={endpoint}
                trailing="chevronRight"
                padding={8}
                onPress={() => dismiss('server')}
              />
            </View>
          </View>
        )
      }
    </Sheet>
  );
}
function Info({
  icon,
  label,
  value,
}: {
  icon: AppIconName;
  label: string;
  value: string;
}) {
  const p = useThemeColors();
  return (
    <View
      style={{
        padding: 16,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 16,
      }}
    >
      <AppIcon name={icon} size={22} color={p.textSecondary} />
      <FlutterText variant="bodyMedium" style={{ color: p.textSecondary }}>
        {label}
      </FlutterText>
      <FlutterText
        variant="bodyMedium"
        numberOfLines={1}
        style={{
          flex: 1,
          textAlign: I18nManager.isRTL ? 'left' : 'right',
          fontWeight: '600',
          color: p.text,
        }}
      >
        {value}
      </FlutterText>
    </View>
  );
}
export function SourceSyncplayRoomSheet({
  isCreate,
  controller,
  onClose,
}: {
  isCreate: boolean;
  controller: SourceSyncplayUiController;
  onClose: () => void;
}) {
  const [room, setRoom] = useState(''),
    [username, setUsername] = useState(
      () =>
        useSettingsStore.getState().settings.syncPlayUserName ||
        generateSourceSyncplayUsername(),
    ),
    [created, setCreated] = useState(() =>
      isCreate ? generateSourceSyncplayRoom() : '',
    ),
    [roomTouched, setRoomTouched] = useState(false),
    [userTouched, setUserTouched] = useState(false),
    values = useRef({ room, username, created }),
    roomRef = useRef<TextInput>(null),
    userRef = useRef<TextInput>(null),
    mounted = useRef(true),
    submitted = useRef(false),
    ownsAction = useSourceDialogOwnership();
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (!isCreate) roomRef.current?.focus();
  }, [isCreate]);
  const allowed = () =>
    mounted.current && !submitted.current && ownsAction();
  const submit = () => {
    if (!allowed()) return;
    // Native input and submit events can arrive before React commits a render.
    const latest = values.current;
    setRoomTouched(true);
    setUserTouched(true);
    if (
      (!isCreate && sourceSyncplayRoomError(latest.room)) ||
      sourceSyncplayUsernameError(latest.username)
    )
      return;
    submitted.current = true;
    const name = sourceTrim(latest.username),
      number = isCreate ? latest.created : sourceTrim(latest.room);
    useSettingsStore.getState().set('syncPlayUserName', name);
    onClose();
    void controller
      .createRoom(number, name)
      .catch(error => log(String(error), 'error'));
  };
  return (
    <Sheet
      title={isCreate ? '创建房间' : '加入房间'}
      showCancel
      primary={{
        label: isCreate ? '创建并加入' : '加入房间',
        icon: isCreate ? 'playCircleOutlineRounded' : 'loginRounded',
        onPress: submit,
      }}
      onClose={onClose}
    >
      {compact => (
        <View
          style={{
            flexDirection: compact ? 'row' : 'column',
            gap: compact ? 12 : 16,
            alignItems: 'stretch',
          }}
        >
          <View style={{ flex: compact ? 1 : undefined }}>
            {isCreate ? (
              <SourceSyncplayRoomNumberCard
                room={created}
                label="房间号"
                refresh={() => {
                  if (!allowed()) return;
                  values.current.created = generateSourceSyncplayRoom();
                  setCreated(values.current.created);
                }}
              />
            ) : (
              <SyncField
                inputRef={roomRef}
                value={room}
                labelText="房间号"
                hintText="6-10 位数字"
                radius={20}
                filled={false}
                keyboardType="number-pad"
                returnKeyType="next"
                submitBehavior="submit"
                errorText={roomTouched ? sourceSyncplayRoomError(room) : null}
                onChange={value => {
                  if (!allowed()) return;
                  const next = filterSourceSkipDigits(value);
                  if (next === values.current.room) return;
                  values.current.room = next;
                  setRoom(next);
                  setRoomTouched(true);
                }}
                onSubmit={() => {
                  if (allowed()) userRef.current?.focus();
                }}
                fieldId="syncplay-room"
              />
            )}
          </View>
          <View style={{ flex: compact ? 1 : undefined }}>
            <SyncField
              inputRef={userRef}
              value={username}
              labelText="昵称"
              hintText=""
              helperText={compact ? null : '4-12 位英文字母，房间内可见'}
              radius={20}
              filled={false}
              returnKeyType="done"
              errorText={
                userTouched ? sourceSyncplayUsernameError(username) : null
              }
              onChange={value => {
                if (allowed()) {
                  values.current.username = value;
                  setUsername(value);
                  setUserTouched(true);
                }
              }}
              onSubmit={submit}
              fieldId="syncplay-username"
            />
          </View>
        </View>
      )}
    </Sheet>
  );
}
export function SourceSyncplayServerSheet({
  onClose,
}: {
  onClose: () => void;
}) {
  const [saved] = useState(
      () => useSettingsStore.getState().settings.syncPlayEndPoint,
    ),
    [selected, setSelected] = useState<string>(() =>
      (SOURCE_SYNCPLAY_OFFICIAL_ENDPOINTS as readonly string[]).includes(saved)
        ? saved
        : SOURCE_SYNCPLAY_CUSTOM_ENDPOINT,
    ),
    [custom, setCustom] = useState(() =>
      (SOURCE_SYNCPLAY_OFFICIAL_ENDPOINTS as readonly string[]).includes(saved)
        ? ''
        : saved,
    ),
    [error, setError] = useState<string | null>(null),
    [focus, setFocus] = useState(false),
    [addressFocused, setAddressFocused] = useState(false),
    values = useRef({ selected, custom }),
    input = useRef<TextInput>(null),
    ownsAction = useSourceDialogOwnership(),
    mounted = useRef(true),
    submitted = useRef(false);
  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (selected === SOURCE_SYNCPLAY_CUSTOM_ENDPOINT && focus)
      input.current?.focus();
  }, [selected, focus]);
  const allowed = () =>
    mounted.current && !submitted.current && ownsAction();
  const save = () => {
    if (!allowed()) return;
    const latest = values.current;
    const isCustom = latest.selected === SOURCE_SYNCPLAY_CUSTOM_ENDPOINT;
    const endpoint = isCustom ? sourceTrim(latest.custom) : latest.selected;
    if (
      isCustom && parseSourceSyncplayEndpoint(endpoint) === null
    ) {
      setError('地址格式为 host:port');
      return;
    }
    submitted.current = true;
    useSettingsStore.getState().set('syncPlayEndPoint', endpoint);
    onClose();
  };
  const options = [
    ...SOURCE_SYNCPLAY_OFFICIAL_ENDPOINTS,
    SOURCE_SYNCPLAY_CUSTOM_ENDPOINT,
  ];
  return (
    <Sheet
      title="同步服务器"
      description="房间成员需使用同一服务器"
      showCancel
      revealFocusedEnd={selected === SOURCE_SYNCPLAY_CUSTOM_ENDPOINT && addressFocused}
      primary={{ label: '保存', onPress: save }}
      onClose={onClose}
    >
      {() => (
        <View>
          <View style={{ gap: SOURCE_SPLIT_ROW_GAP }}>
            {options.map((endpoint, index) => (
              <SourceSyncplayTile
                key={endpoint}
                split={{ first: index === 0, last: index === options.length - 1 }}
                title={endpoint}
                icon={
                  endpoint === SOURCE_SYNCPLAY_CUSTOM_ENDPOINT
                    ? 'editOutline'
                    : 'public'
                }
                selected={selected === endpoint}
                trailing={selected === endpoint ? 'check' : undefined}
                onPress={() => {
                  if (!allowed()) return;
                  values.current.selected = endpoint;
                  setSelected(endpoint);
                  setError(null);
                  setFocus(endpoint === SOURCE_SYNCPLAY_CUSTOM_ENDPOINT);
                  if (endpoint !== SOURCE_SYNCPLAY_CUSTOM_ENDPOINT)
                    setAddressFocused(false);
                }}
              />
            ))}
          </View>
          {selected === SOURCE_SYNCPLAY_CUSTOM_ENDPOINT ? (
            <View style={{ marginTop: 16 }}>
              <SyncField
                inputRef={input}
                value={custom}
                labelText="服务器地址"
                hintText="example.com:8996"
                radius={20}
                filled={false}
                keyboardType="url"
                returnKeyType="done"
                onFocusChange={setAddressFocused}
                errorText={error}
                onChange={value => {
                  if (!allowed() || values.current.selected !== SOURCE_SYNCPLAY_CUSTOM_ENDPOINT) return;
                  values.current.custom = value;
                  setCustom(value);
                  setError(null);
                }}
                onSubmit={() => {}}
                fieldId="syncplay-endpoint"
              />
            </View>
          ) : null}
        </View>
      )}
    </Sheet>
  );
}

function SyncField(props: React.ComponentProps<typeof SourceOutlinedField>) {
  const alive = useRef(false);
  useLayoutEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  return (
    <SourceOutlinedField
      {...props}
      onChange={value => {
        if (alive.current) props.onChange(value);
      }}
      onSubmit={() => {
        if (alive.current) props.onSubmit();
      }}
    />
  );
}
