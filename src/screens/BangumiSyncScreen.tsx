import { sourceTrim } from '@/utils/source-string';
import { useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Keyboard,
  Linking,
  Pressable,
  TextInput,
  View,
} from 'react-native';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { Page } from '@/components/Ui';
import { FlutterText as Text } from '@/components/FlutterText';
import { SourceOutlinedField } from '@/components/SourceOutlinedField';
import { SourceStateAction } from '@/components/SourceStateAction';
import { MaterialButton } from '@/components/MaterialUi';
import { SettingsSwitchTile } from '@/components/SettingsControls';
import { MaterialSwitch } from '@/components/MaterialSwitch';
import {
  SyncExpansion,
  SyncFeedback,
  SyncPageIntro,
  SyncRadioTile,
} from '@/components/SourceSyncWidgets';
import { useSettingsStore } from '@/stores/settings-store';
import {
  describeCollectSyncError,
  pingSourceBangumi,
  saveSourceBangumiToken,
  setSourceBangumiEnabled,
  sourceBangumiInitialized,
  syncSourceCollectibles,
  useSourceBangumiConnection,
} from '@/services/source-collect-sync';
import { useThemeColors } from '@/theme/colors';
type Action = 'verify' | 'connect' | 'sync';
const priorities = [
  {
    value: 'local',
    label: '本地优先',
    title: '以本机为准',
    subtitle: '用本机状态更新 Bangumi',
  },
  {
    value: 'remote',
    label: 'Bangumi优先',
    title: '以 Bangumi 为准',
    subtitle: '用 Bangumi 状态更新本机',
  },
  {
    value: 'newest',
    label: '最新优先',
    title: '保留最近更新',
    subtitle: '比较两边的更新时间',
  },
] as const;
/** Source BangumiSyncPage: draft credentials never affect requests before
 * validation succeeds. Connection, route action and sync progress stay distinct. */
export function BangumiSyncScreen() {
  const focused = useIsFocused();
  const p = useThemeColors(),
    nav = useNavigation(),
    settings = useSettingsStore(s => s.settings),
    connection = useSourceBangumiConnection();
  const [token, setToken] = useState(settings.bangumiAccessToken),
    [visible, setVisible] = useState(false),
    [action, setAction] = useState<Action | null>(null),
    [tokenError, setTokenError] = useState<string | null>(null),
    [tokenStatus, setTokenStatus] = useState<string | null>(null),
    [message, setMessage] = useState<string | null>(null),
    [failed, setFailed] = useState(false),
    [progress, setProgress] = useState<number | null>(null);
  const field = useRef<TextInput>(null),
    live = useRef(true),
    actionRef = useRef<Action | null>(null),
    busyRef = useRef(false);
  const busy = action !== null || connection.isConnecting;
  busyRef.current = busy;
  const configured = !!sourceTrim(settings.bangumiAccessToken),
    initialized = sourceBangumiInitialized(),
    username = initialized ? connection.username : '';
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  useEffect(() => {
    const off = nav.addListener('beforeRemove', e => {
      if (busyRef.current) e.preventDefault();
    });
    const back = focused
      ? BackHandler.addEventListener('hardwareBackPress', () => busyRef.current)
      : null;
    return () => {
      off();
      back?.remove();
    };
  }, [nav, focused]);
  const begin = (next: Action) => {
    if (actionRef.current || useSourceBangumiConnection.getState().isConnecting)
      return false;
    actionRef.current = next;
    setAction(next);
    return true;
  };
  const finish = () => {
    actionRef.current = null;
    if (live.current) setAction(null);
  };
  const save = async () => {
    if (actionRef.current || connection.isConnecting) return;
    if (!sourceTrim(token)) {
      setTokenError('请填写 Access Token');
      return;
    }
    Keyboard.dismiss();
    if (!begin('verify')) return;
    setTokenError(null);
    setTokenStatus(null);
    setMessage(null);
    setFailed(false);
    try {
      await saveSourceBangumiToken(token);
      if (live.current) {
        setToken(useSettingsStore.getState().settings.bangumiAccessToken);
        setTokenStatus(
          `已连接 ${useSourceBangumiConnection.getState().username}`,
        );
      }
    } catch (error) {
      if (live.current)
        setTokenError(`${describeCollectSyncError(error)}。修改未保存`);
    } finally {
      finish();
    }
  };
  const connect = async (operation: () => Promise<unknown>) => {
    if (!begin('connect')) return;
    setMessage(null);
    setFailed(false);
    try {
      await operation();
    } catch (error) {
      if (live.current) {
        setMessage(describeCollectSyncError(error));
        setFailed(true);
      }
    } finally {
      finish();
    }
  };
  const sync = async () => {
    if (actionRef.current || connection.isConnecting) return;
    if (
      sourceTrim(token) !==
      sourceTrim(useSettingsStore.getState().settings.bangumiAccessToken)
    ) {
      setFailed(true);
      setMessage('账号信息已修改，请先验证并保存。');
      return;
    }
    if (!begin('sync')) return;
    setFailed(false);
    setProgress(null);
    setMessage('正在连接 Bangumi…');
    try {
      await syncSourceCollectibles((msg, current, total) => {
        if (live.current) {
          setMessage(total > 0 ? `${msg} · ${current} / ${total}` : msg);
          setProgress(
            total > 0 ? Math.max(0, Math.min(1, current / total)) : null,
          );
        }
      });
      if (live.current) setMessage('追番状态已同步');
    } catch (error) {
      if (live.current) {
        setFailed(true);
        setMessage(describeCollectSyncError(error));
      }
    } finally {
      finish();
    }
  };
  const getToken = async () => {
    try {
      const opened = await Linking.openURL(
        'https://next.bgm.tv/demo/access-token',
      );
      if (opened === false && live.current)
        setTokenError('无法打开浏览器，请稍后重试');
    } catch {
      if (live.current) setTokenError('无法打开浏览器，请稍后重试');
    }
  };
  const feedback =
      message ?? (tokenError === null ? connection.lastError : null),
    priority = priorities.find(x => x.value === settings.bangumiSyncPriority)!;
  return (
    <Page
      settingsPane
      flatHeader
      title="追番同步"
      onBack={() => {
        if (!busyRef.current) nav.goBack();
      }}
      contentStyle={{
        maxWidth: 760,
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 32,
        gap: 20,
      }}
    >
      <SyncPageIntro
        icon="bookmarksRounded"
        title="Bangumi"
        description="同步想看、在看、看过等追番状态。"
      />
      <SyncExpansion
        icon="accountCircleOutline"
        title={configured ? 'Bangumi 账号' : '连接 Bangumi 账号'}
        subtitle={
          initialized
            ? username
            : configured
              ? '已保存授权信息'
              : '使用 Access Token 授权'
        }
        initiallyExpanded={!configured}
        maintainState
      >
        <View style={{ height: 12 }} />
        <SourceOutlinedField
          fieldId="bangumi-token"
          labelText="Access Token"
          value={token}
          enabled={!busy}
          secret={!visible}
          hintText=""
          radius={4}
          helperText={action === 'verify' ? '正在验证…' : tokenStatus}
          errorText={tokenError}
          inputRef={field}
          onChange={value => {
            setToken(value);
            setTokenError(null);
            setTokenStatus(null);
          }}
          onSubmit={() => void save()}
          onSuffixPress={() => setVisible(v => !v)}
          suffixLabel={visible ? '隐藏授权码' : '显示授权码'}
          suffixIcon={visible ? 'visibilityOff' : 'visibilityRounded'}
          suffixDisabled={false}
        />
        <View
          style={{
            marginTop: 16,
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'flex-end',
            gap: 12,
            rowGap: 8,
          }}
        >
          <MaterialButton
            kind="text"
            label="获取授权码"
            icon="openInNewRounded"
            iconSize={18}
            disabled={busy}
            onPress={() => void getToken()}
          />
          <SourceStateAction
            label={action === 'verify' ? '正在验证…' : '验证并保存'}
            icon="check"
            tonal
            disabled={busy}
            onPress={() => void save()}
          />
        </View>
      </SyncExpansion>
      <View>
        <SettingsSwitchTile
          title="自动同步追番"
          description={
            configured
              ? '修改追番状态时同步到 Bangumi'
              : '请先连接 Bangumi 账号'
          }
          icon="sync"
          value={settings.bangumiSyncEnable}
          disabled={!configured || busy}
          onChange={value => void connect(() => setSourceBangumiEnabled(value))}
          edgeStyle={{
            borderRadius: 24,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            borderBottomLeftRadius: 24,
            borderBottomRightRadius: 24,
          }}
        />
        {configured ? (
          <View
            style={{
              paddingLeft: 16,
              paddingRight: 8,
              paddingTop: 4,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <Text variant="bodySmall" style={{ flex: 1, color: p.text }}>
              {action === 'connect' || connection.isConnecting
                ? '正在连接…'
                : initialized
                  ? `已连接 · ${username}`
                  : '尚未验证连接'}
            </Text>
            <MaterialButton
              kind="text"
              label={connection.lastError ? '重试连接' : '测试连接'}
              disabled={busy}
              onPress={() => void connect(pingSourceBangumi)}
            />
          </View>
        ) : null}
      </View>
      <SourceStateAction
        label={action === 'sync' ? '正在同步追番…' : '立即同步追番'}
        icon="sync"
        disabled={!settings.bangumiSyncEnable || !configured || busy}
        onPress={() => void sync()}
      />
      {feedback !== null ? (
        <SyncFeedback
          message={feedback}
          error={failed || connection.lastError !== null}
          busy={action === 'sync'}
          progress={progress}
        />
      ) : null}
      <SyncExpansion
        icon="tune"
        title="同步偏好"
        subtitle={`状态冲突时：${priority.label}`}
        bodyPadding={12}
      >
        {priorities.map(option => (
          <SyncRadioTile
            key={option.value}
            title={option.title}
            subtitle={option.subtitle}
            selected={settings.bangumiSyncPriority === option.value}
            disabled={busy}
            onPress={() => {
              if (!busy)
                useSettingsStore
                  .getState()
                  .set('bangumiSyncPriority', option.value);
            }}
          />
        ))}
        <View
          style={{
            height: 1,
            backgroundColor: p.divider,
            marginHorizontal: 16,
            marginVertical: 8,
          }}
        />
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="同步结果提示，修改追番状态后显示同步结果"
          accessibilityState={{
            checked: settings.bangumiImmediateSyncToastEnable,
            disabled: busy,
          }}
          disabled={busy}
          onPress={() => {
            if (!busy)
              useSettingsStore
                .getState()
                .set(
                  'bangumiImmediateSyncToastEnable',
                  !settings.bangumiImmediateSyncToastEnable,
                );
          }}
          style={{
            paddingHorizontal: 16,
            paddingVertical: 8,
            minHeight: 72,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 16,
          }}
        >
          <View style={{ flex: 1 }}>
            <Text
              variant="bodyLarge"
              style={{ color: busy ? p.text + '61' : p.text }}
            >
              同步结果提示
            </Text>
            <Text
              variant="bodyMedium"
              style={{ color: busy ? p.text + '61' : p.textSecondary }}
            >
              修改追番状态后显示同步结果
            </Text>
          </View>
          <MaterialSwitch
            accessible={false}
            value={settings.bangumiImmediateSyncToastEnable}
            disabled={busy}
            onChange={value => {
              if (!busy)
                useSettingsStore
                  .getState()
                  .set('bangumiImmediateSyncToastEnable', value);
            }}
          />
        </Pressable>
      </SyncExpansion>
    </Page>
  );
}
