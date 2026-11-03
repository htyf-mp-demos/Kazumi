import {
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
import { FlutterText } from './FlutterText';
import { FlutterLoadingIndicator } from './FlutterLoadingIndicator';
import { SourceRouteBottomSheet } from './SourceRouteBottomSheet';
import { SourceOutlinedField } from './SourceOutlinedField';
import { SourceSyncplayButton } from './SourceSyncplayButton';
import { SourceSyncplayTile } from './SourceSyncplayTile';
import { useSourceDialogRoute } from './SourceDialogRouteContext';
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
    [top, setTop] = useState<number | null>(() => {
      const c = Keyboard.metrics?.();
      return c &&
        c.height > 0 &&
        c.width >= window.width &&
        c.screenY < Dimensions.get('screen').height
        ? c.screenY
        : null;
    }),
    root = useRef<View>(null),
    [bottom, setBottom] = useState(window.height);
  const sample = () =>
    root.current?.measureInWindow((_x, y, _w, h) => setBottom(y + h));
  useEffect(() => {
    const update = (event: KeyboardEvent) => {
      const c = event.endCoordinates;
      setTop(
        c.height > 0 &&
          c.width >= window.width &&
          c.screenY < Dimensions.get('screen').height
          ? c.screenY
          : null,
      );
      requestAnimationFrame(sample);
    };
    const subscriptions = [
      Keyboard.addListener('keyboardDidShow', update),
      Keyboard.addListener('keyboardWillChangeFrame', update),
      Keyboard.addListener('keyboardDidHide', () => setTop(null)),
      Keyboard.addListener('keyboardWillHide', () => setTop(null)),
    ];
    return () => subscriptions.forEach(s => s.remove());
  }, [window.width]);
  return { root, sample, inset: top === null ? 0 : Math.max(0, bottom - top) };
}
function Sheet({
  title,
  description,
  primary,
  showCancel = false,
  onClose,
  children,
}: {
  title: string;
  description: string;
  primary?: RuleDialogAction;
  showCancel?: boolean;
  onClose: () => void;
  children: (compact: boolean) => ReactNode;
}) {
  const p = useThemeColors(),
    window = useWindowDimensions(),
    route = useSourceDialogRoute(),
    keyboard = useSyncplayKeyboardInset(),
    compact =
      window.width > window.height &&
      Math.min(window.width, window.height) < 600;
  useLayoutEffect(
    () =>
      route?.id === undefined
        ? undefined
        : sourceDialogRoutes.setClose(route.id, onClose),
    [route?.id, onClose],
  );
  return (
    <SourceRouteBottomSheet
      expanded={false}
      heightFactor={0.8}
      compactLandscapeHeightFactor={0.95}
      onClose={onClose}
    >
      <View
        ref={keyboard.root}
        collapsable={false}
        onLayout={keyboard.sample}
        style={{ flexShrink: 1, paddingBottom: keyboard.inset }}
      >
        <View
          style={{ paddingHorizontal: 24, paddingBottom: compact ? 8 : 16 }}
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
              {compact && primary ? (
                <SourceSyncplayButton action={primary} />
              ) : null}
              <IconButton
                label="关闭"
                icon="close"
                color={p.textSecondary}
                onPress={onClose}
              />
            </View>
          </View>
          {!(compact && keyboard.inset > 0) ? (
            <FlutterText
              variant="bodyMedium"
              style={{ marginTop: 4, color: p.textSecondary }}
            >
              {description}
            </FlutterText>
          ) : null}
        </View>
        <ScrollView
          style={{ flexShrink: 1 }}
          contentContainerStyle={{ paddingHorizontal: 24 }}
          keyboardShouldPersistTaps="handled"
        >
          {children(compact)}
        </ScrollView>
        {compact ? (
          <View style={{ height: 12 }} />
        ) : showCancel || primary ? (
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
                action={{ label: '取消', kind: 'text', onPress: onClose }}
              />
            ) : null}
            <View style={{ flex: 1 }} />
            {primary ? <SourceSyncplayButton action={primary} /> : null}
          </View>
        ) : (
          <View style={{ height: 24 }} />
        )}
      </View>
    </SourceRouteBottomSheet>
  );
}
function IconButton({
  label,
  icon,
  onPress,
  color,
}: {
  label: string;
  icon: AppIconName;
  onPress: () => void;
  color?: string;
}) {
  const p = useThemeColors(),
    ink = useSourceInkRipple();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      onPressIn={e =>
        ink.begin(
          [
            (e.nativeEvent.locationX ?? 24) - 4,
            (e.nativeEvent.locationY ?? 24) - 4,
          ],
          [40, 40],
          color ?? p.text,
          26,
        )
      }
      onPressOut={() => ink.confirm()}
      style={{
        width: 48,
        height: 48,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 24,
        overflow: 'hidden',
      }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 20,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon name={icon} size={24} color={color ?? p.text} />
        {ink.layer}
      </View>
    </Pressable>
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
  return (
    <IconButton
      label={model.current.copied ? '已复制' : '复制'}
      icon={model.current.copied ? 'check' : 'copyRounded'}
      onPress={() => model.current?.copy()}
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
        <IconButton label="重新生成" icon="refresh" onPress={refresh} />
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
      <FlutterText
        variant="headlineSmall"
        accessible={false}
        pointerEvents="none"
        numberOfLines={1}
        style={{
          position: 'absolute',
          opacity: 0,
          width: 100000,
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
    </View>
  );
}
function Choice({
  icon,
  title,
  description,
  onPress,
}: {
  icon: AppIconName;
  title: string;
  description: string;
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
        <FlutterText
          variant="bodyMedium"
          style={{ marginTop: 4, color: p.textSecondary }}
        >
          {description}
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
      description="和朋友同步看番"
      primary={primary}
      onClose={() => onClose()}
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
            <FlutterText
              variant="bodySmall"
              style={{ marginTop: 12, color: p.textSecondary }}
            >
              分享房间号，好友即可加入
            </FlutterText>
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
              style={{ flexDirection: 'row', gap: 12, alignItems: 'stretch' }}
            >
              <Choice
                icon="addCircle"
                title="创建房间"
                description="邀请朋友加入"
                onPress={() => onClose('create')}
              />
              <Choice
                icon="loginRounded"
                title="加入房间"
                description="输入房间号"
                onPress={() => onClose('join')}
              />
            </View>
            <View style={{ marginTop: 16 }}>
              <SourceSyncplayTile
                title="同步服务器"
                subtitle={endpoint}
                trailing="chevronRight"
                padding={8}
                onPress={() => onClose('server')}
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
    roomRef = useRef<TextInput>(null),
    userRef = useRef<TextInput>(null),
    mounted = useRef(true),
    submitted = useRef(false),
    route = useSourceDialogRoute();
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
    mounted.current && !submitted.current && (route?.isCurrent ?? true);
  const submit = () => {
    if (!allowed()) return;
    setRoomTouched(true);
    setUserTouched(true);
    if (
      (!isCreate && sourceSyncplayRoomError(room)) ||
      sourceSyncplayUsernameError(username)
    )
      return;
    submitted.current = true;
    const name = sourceTrim(username),
      number = isCreate ? created : sourceTrim(room);
    useSettingsStore.getState().set('syncPlayUserName', name);
    onClose();
    void controller
      .createRoom(number, name)
      .catch(error => log(String(error), 'error'));
  };
  return (
    <Sheet
      title={isCreate ? '创建房间' : '加入房间'}
      description={isCreate ? '将房间号分享给好友' : '输入好友的房间号'}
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
                  if (allowed()) setCreated(generateSourceSyncplayRoom());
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
                errorText={roomTouched ? sourceSyncplayRoomError(room) : null}
                onChange={value => {
                  if (!allowed()) return;
                  const next = filterSourceSkipDigits(value);
                  if (next === room) return;
                  setRoom(next);
                  setRoomTouched(true);
                }}
                onSubmit={() => userRef.current?.focus()}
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
  const p = useThemeColors();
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
    input = useRef<TextInput>(null),
    route = useSourceDialogRoute(),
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
    mounted.current && !submitted.current && (route?.isCurrent ?? true);
  const save = () => {
    if (!allowed()) return;
    const endpoint =
      selected === SOURCE_SYNCPLAY_CUSTOM_ENDPOINT
        ? sourceTrim(custom)
        : selected;
    if (
      selected === SOURCE_SYNCPLAY_CUSTOM_ENDPOINT &&
      parseSourceSyncplayEndpoint(endpoint) === null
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
      primary={{ label: '保存', onPress: save }}
      onClose={onClose}
    >
      {() => (
        <View>
          <View style={{ gap: 4 }}>
            {options.map((endpoint, index) => (
              <View
                key={endpoint}
                style={{
                  borderTopLeftRadius: index === 0 ? 24 : 4,
                  borderTopRightRadius: index === 0 ? 24 : 4,
                  borderBottomLeftRadius: index === options.length - 1 ? 24 : 4,
                  borderBottomRightRadius:
                    index === options.length - 1 ? 24 : 4,
                  overflow: 'hidden',
                  backgroundColor: p.surface,
                }}
              >
                <SourceSyncplayTile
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
                    setSelected(endpoint);
                    setError(null);
                    setFocus(endpoint === SOURCE_SYNCPLAY_CUSTOM_ENDPOINT);
                  }}
                />
              </View>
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
                errorText={error}
                onChange={value => {
                  if (!allowed()) return;
                  setCustom(value);
                  if (error !== null) setError(null);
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
