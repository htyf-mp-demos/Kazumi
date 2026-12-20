import { useRef, useState } from 'react';
import { Keyboard, TextInput, View } from 'react-native';
import { Page } from '@/components/Ui';
import { SourceOutlinedField } from '@/components/SourceOutlinedField';
import { SourceStateAction } from '@/components/SourceStateAction';
import { MaterialButton } from '@/components/MaterialUi';
import { SyncFeedback, SyncPageIntro } from '@/components/SourceSyncWidgets';
import { useSettingsBusyGuard } from '@/hooks/useSettingsBusyGuard';
import { useSettingsStore } from '@/stores/settings-store';
import { initWebdav, setWebdavEnabled } from '@/services/webdav';
import { log } from '@/services/logger';
import { sourceTrim } from '@/utils/source-string';
import { sourceWebdavUrl } from '@/utils/source-sync-settings';
import { useThemeColors } from '@/theme/colors';

/** Source WebDavServerPage: validated drafts persist BEFORE connection testing;
 * failed connection retains drafts but disables master and all content flags. */
export function WebdavServerScreen() {
  const p = useThemeColors(),
    guard = useSettingsBusyGuard();
  const [initial] = useState(() => useSettingsStore.getState().settings);
  const [url, setUrl] = useState(initial.webDavURL),
    [username, setUsername] = useState(initial.webDavUsername),
    [password, setPassword] = useState(initial.webDavPassword),
    [visible, setVisible] = useState(false),
    [urlError, setUrlError] = useState<string | null>(null),
    [message, setMessage] = useState<string | null>(null),
    [failed, setFailed] = useState(false);
  const urlRef = useRef<TextInput>(null),
    userRef = useRef<TextInput>(null),
    passwordRef = useRef<TextInput>(null);
  const invalid = '请输入完整的 http:// 或 https:// 地址';
  const changed = () => {
    if (!guard.busyRef.current) setMessage(null);
  };
  const save = async () => {
    if (guard.busyRef.current) return;
    if (!sourceWebdavUrl(url)) {
      setUrlError(invalid);
      return;
    }
    setUrlError(null);
    Keyboard.dismiss();
    if (!guard.begin()) return;
    setFailed(false);
    setMessage('正在测试连接…');
    const set = useSettingsStore.getState().set;
    try {
      set('webDavURL', sourceTrim(url));
      set('webDavUsername', sourceTrim(username));
      set('webDavPassword', password);
      await initWebdav();
      if (guard.live.current) setMessage('连接成功，配置已保存');
    } catch (error) {
      log(`WebDAV configuration failed: ${String(error)}`, 'warning');
      await setWebdavEnabled(false);
      if (guard.live.current) {
        setFailed(true);
        setMessage(
          '连接失败，同步已关闭。请检查服务器地址、账号和密码后重试。',
        );
      }
    } finally {
      guard.finish();
    }
  };
  return (
    <Page
      settingsPane
      flatHeader
      title="同步服务器"
      onBack={guard.goBack}
      contentStyle={{
        maxWidth: 680,
        paddingHorizontal: 20,
        paddingTop: 12,
        paddingBottom: 32,
        gap: 20,
      }}
    >
      <SyncPageIntro
        icon="dnsRounded"
        title="连接 WebDAV"
        description="连接凭据仅保存在本地，部分网盘需使用应用授权码"
      />
      <View
        style={{
          backgroundColor: p.surface,
          borderRadius: 24,
          padding: 20,
          gap: 20,
          overflow: 'hidden',
        }}
      >
        <SourceOutlinedField
          labelText="服务器地址"
          fieldId="webdav-url"
          value={url}
          enabled={!guard.busy}
          radius={4}
          hintText="https://example.com/dav/"
          keyboardType="url"
          returnKeyType="next"
          errorMaxLines={3}
          errorText={urlError}
          inputRef={urlRef}
          onSubmit={() => userRef.current?.focus()}
          onChange={text => {
            setUrl(text);
            changed();
          }}
        />
        <SourceOutlinedField
          labelText="用户名"
          fieldId="webdav-username"
          value={username}
          enabled={!guard.busy}
          radius={4}
          hintText=""
          returnKeyType="next"
          inputRef={userRef}
          onSubmit={() => passwordRef.current?.focus()}
          onChange={text => {
            setUsername(text);
            changed();
          }}
        />
        <SourceOutlinedField
          labelText="密码或应用授权码"
          fieldId="webdav-password"
          value={password}
          enabled={!guard.busy}
          radius={4}
          hintText=""
          secret={!visible}
          returnKeyType="done"
          inputRef={passwordRef}
          onSubmit={() => void save()}
          suffixLabel={visible ? '隐藏密码' : '显示密码'}
          suffixIcon={visible ? 'visibilityOff' : 'visibilityRounded'}
          suffixDisabled={false}
          onSuffixPress={() => setVisible(x => !x)}
          onChange={text => {
            setPassword(text);
            changed();
          }}
        />
      </View>
      <SourceStateAction
        label={guard.busy ? '正在测试连接…' : '保存并测试'}
        icon="cloudDoneRounded"
        disabled={guard.busy}
        onPress={() => void save()}
      />
      {message !== null ? (
        <SyncFeedback message={message} error={failed} busy={guard.busy} />
      ) : null}
      {message !== null && !guard.busy && !failed ? (
        <MaterialButton
          kind="text"
          label="返回同步设置"
          onPress={guard.goBack}
        />
      ) : null}
    </Page>
  );
}
