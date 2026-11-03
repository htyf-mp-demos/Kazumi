import { sourcePluginController } from '@/stores/plugin-catalog-store';
import { useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { CaptchaDetectType, CaptchaType, type PluginRule } from '@/collector';
import { AppIcon, settingsBackIcon } from '@/components/AppIcon';
import { FlutterText } from '@/components/FlutterText';
import { MaterialButton } from '@/components/MaterialUi';
import { ScreenHeader } from '@/components/ScreenHeader';
import { ScriptRuleEditor } from '@/screens/ScriptRuleEditor';
import { ApiRuleFields, editorMethods } from '@/components/ApiRuleFields';
import {
  ChipPicker,
  EditorAnimatedSection,
  EditorChoiceGroup,
  EditorSubheader,
  FormField,
  FormSection,
  SwitchField,
} from '@/components/RuleEditorFields';
import type { RootStackParamList } from '@/navigation/types';
import { useSettingsPane } from '@/navigation/SettingsPaneContext';
import { colors, useThemeColors } from '@/theme/colors';
import {
  apiEditorDraft,
  buildEditorRule,
  ruleEditorErrorText,
} from '@/utils/rule-editor';
const modes = [
  { label: 'XPath', value: 'xpath' as const },
  { label: 'API', value: 'api' as const },
];
const sections = [
  { label: '基本', value: 0 },
  { label: '搜索', value: 1 },
  { label: '选集', value: 2 },
  { label: '高级', value: 3 },
];
export function PluginEditorScreen() {
  const route = useRoute<RouteProp<RootStackParamList, 'PluginEditor'>>();
  return route.params.rule.scriptSource
    ? <ScriptRuleEditor rule={route.params.rule} />
    : <JsonRuleEditor />;
}
function JsonRuleEditor() {
  useThemeColors();
  const navigation = useNavigation<StackNavigationProp<RootStackParamList>>();
  const route = useRoute<RouteProp<RootStackParamList, 'PluginEditor'>>();
  const pane = useSettingsPane(),
    safe = useSafeAreaInsets(),
    { fontScale } = useWindowDimensions();
  const saveRule = (rule: PluginRule) =>
    sourcePluginController.updatePlugins([rule]);
  const [draft, setDraft] = useState<PluginRule>(() => ({
    ...route.params.rule,
    searchMode: route.params.rule.searchMode ?? 'xpath',
    chapterMode: route.params.rule.chapterMode ?? 'xpath',
  }));
  const [search, setSearch] = useState(() =>
    apiEditorDraft(draft.searchApiConfig),
  );
  const [chapter, setChapter] = useState(() =>
    apiEditorDraft(draft.chapterApiConfig),
  );
  const [section, setSection] = useState(0),
    [error, setError] = useState<string | null>(null),
    [saving, setSaving] = useState(false);
  const savingRef = useRef(false),
    scroll = useRef<ScrollView>(null);
  const update = (patch: Partial<PluginRule>) =>
    setDraft(value => ({ ...value, ...patch }));
  const anti = draft.antiCrawlerConfig;
  const updateAnti = (patch: Partial<typeof anti>) =>
    update({ antiCrawlerConfig: { ...anti, ...patch } });
  const field = (
    key:
      | 'name'
      | 'version'
      | 'baseUrl'
      | 'searchURL'
      | 'searchList'
      | 'searchName'
      | 'searchResult'
      | 'chapterRoads'
      | 'chapterResult'
      | 'userAgent'
      | 'referer',
    label: string,
    helper?: string,
  ) => (
    <FormField
      key={key}
      label={label}
      value={draft[key]}
      onChangeText={value => update({ [key]: value })}
      helper={helper}
    />
  );
  const antiField = (
    key:
      | 'captchaDetectValue'
      | 'captchaImage'
      | 'captchaInput'
      | 'captchaButton'
      | 'captchaScript',
    label: string,
    placeholder: string,
    helper: string,
    maxLines = 1,
  ) => (
    <FormField
      label={label}
      value={anti[key]}
      onChangeText={value => updateAnti({ [key]: value })}
      placeholder={placeholder}
      helper={helper}
      maxLines={maxLines}
    />
  );
  const showError = (reason: unknown) => {
    setError(ruleEditorErrorText(reason));
    scroll.current?.scrollTo({ y: 0, animated: true });
  };
  const test = () => {
    try {
      navigation.navigate('PluginTest', {
        rule: buildEditorRule(draft, search, chapter),
      });
    } catch (reason) {
      showError(reason);
    }
  };
  const save = async () => {
    if (savingRef.current) return;
    try {
      const rule = buildEditorRule(draft, search, chapter);
      savingRef.current = true;
      setSaving(true);
      setError(null);
      await saveRule(rule);
      navigation.goBack();
    } catch (reason) {
      showError(reason);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };
  const searchSection = section === 1;
  const mode = searchSection ? draft.searchMode : draft.chapterMode;
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScreenHeader
        backIcon={settingsBackIcon}
        title="规则编辑器"
        showBack
        onBack={() => navigation.goBack()}
      />
      <ScrollView
        ref={scroll}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingLeft: 16 + (pane ? 0 : safe.left),
          paddingRight: 16 + (pane ? 0 : safe.right),
          paddingTop: 12,
          paddingBottom: 24,
        }}
      >
        <View style={{ width: '100%', maxWidth: 900, alignSelf: 'center' }}>
          <View
            style={{
              padding: 24,
              borderRadius: 32,
              backgroundColor: colors.primarySoft,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                gap: 16,
              }}
            >
              <FlutterText
                variant="headlineMedium"
                style={{
                  flex: 1,
                  fontWeight: '700',
                  color: colors.onPrimaryContainer,
                }}
              >
                {route.params.rule.name || '编写新规则'}
              </FlutterText>
              <AppIcon
                name="editNote"
                size={32}
                color={colors.onPrimaryContainer}
              />
            </View>
            <FlutterText
              variant="bodyMedium"
              style={{ marginTop: 8, color: colors.onPrimaryContainer }}
            >
              从站点信息到搜索与选集，逐步配置你的番剧来源。
            </FlutterText>
          </View>
          <View style={{ height: 20 }} />
          {error ? (
            <View
              accessibilityRole="alert"
              style={{
                padding: 16,
                borderRadius: 20,
                backgroundColor: colors.errorContainer,
                marginBottom: 16,
              }}
            >
              <FlutterText
                variant="bodyMedium"
                style={{ color: colors.onErrorContainer }}
              >
                {error}
              </FlutterText>
            </View>
          ) : null}
          <EditorChoiceGroup
            value={section}
            options={sections}
            onChange={setSection}
          />
          <View style={{ height: 16 }} />
          {section === 0 ? (
            <FormSection
              title="基本信息"
              description="规则的名称、版本与站点地址"
              icon="info"
            >
              <View style={{ gap: 20 }}>
                {field('name', '规则名称')}
                {field('version', '规则版本')}
                {field('baseUrl', '基础地址（URL）')}
              </View>
            </FormSection>
          ) : section === 3 ? (
            <FormSection
              title="高级选项"
              description="行为、网络与反反爬虫配置"
              icon="tune"
            >
              <EditorSubheader label="行为设置" />
              <SwitchField
                label="简易解析"
                description="使用简易解析器而不是现代解析器"
                value={draft.useLegacyParser}
                onValueChange={useLegacyParser => update({ useLegacyParser })}
              />
              <SwitchField
                label="广告过滤"
                description="启用 HLS 广告过滤"
                value={draft.adBlocker}
                onValueChange={adBlocker => update({ adBlocker })}
              />
              <EditorSubheader label="网络设置" />
              {field(
                'userAgent',
                '用户代理（User-Agent）',
                '仅用于播放器和下载器。',
              )}
              <View style={{ height: 16 }} />
              {field(
                'referer',
                '播放请求来源（Referer）',
                '仅用于播放器和下载器。',
              )}
              {draft.searchMode === 'xpath' ? (
                <>
                  <EditorSubheader label="反反爬虫" />
                  <SwitchField
                    label="启用反反爬虫"
                    description="检索失败时显示验证码验证按钮而非重试"
                    value={anti.enabled}
                    onValueChange={enabled => updateAnti({ enabled })}
                  />
                  <EditorAnimatedSection activeKey={String(anti.enabled)}>
                    {anti.enabled ? (
                      <View style={{ paddingTop: 8, gap: 16 }}>
                        <ChipPicker
                          label="验证类型"
                          value={anti.captchaType}
                          options={[
                            {
                              label: '图片验证码',
                              value: CaptchaType.imageCaptcha,
                            },
                            {
                              label: '自动点击',
                              value: CaptchaType.autoClickButton,
                            },
                            {
                              label: '自定义脚本',
                              value: CaptchaType.customJavaScript,
                            },
                          ]}
                          description={
                            anti.captchaType === CaptchaType.imageCaptcha
                              ? '展示验证码图片，由用户手动输入'
                              : anti.captchaType === CaptchaType.autoClickButton
                                ? '检测到验证按钮后自动模拟点击'
                                : '加载页面后执行规则内的验证脚本'
                          }
                          onChange={captchaType => updateAnti({ captchaType })}
                        />
                        <ChipPicker
                          label="验证页检测方式"
                          value={anti.captchaDetectType}
                          options={[
                            { label: 'XPath', value: CaptchaDetectType.xpath },
                            { label: '文本', value: CaptchaDetectType.text },
                            { label: '正则', value: CaptchaDetectType.regex },
                          ]}
                          description="优先使用该标记判断搜索响应是否为验证页"
                          onChange={captchaDetectType =>
                            updateAnti({ captchaDetectType })
                          }
                        />
                        {antiField(
                          'captchaDetectValue',
                          '验证页检测值',
                          anti.captchaDetectType === CaptchaDetectType.text
                            ? '身份验证'
                            : anti.captchaDetectType === CaptchaDetectType.regex
                              ? '身份验证|smart_verify'
                              : '//button[@id="verify"]',
                          '留空时使用验证码图片或验证按钮的 XPath 进行检测。',
                        )}
                        {anti.captchaType === CaptchaType.imageCaptcha ? (
                          <>
                            {antiField(
                              'captchaImage',
                              '验证码图片（XPath）',
                              '//img[@class="captcha"]',
                              '填写验证码图片元素的 XPath。',
                            )}
                            {antiField(
                              'captchaInput',
                              '验证码输入框（XPath）',
                              '//input[@name="captcha"]',
                              '填写验证码输入框元素的 XPath。',
                            )}
                          </>
                        ) : null}
                        {anti.captchaType === CaptchaType.customJavaScript
                          ? antiField(
                              'captchaScript',
                              '验证脚本（JavaScript）',
                              'KazumiCaptcha.log("ready"); KazumiCaptcha.done();',
                              '可调用 KazumiCaptcha.log、clicked、done 和 fail。',
                              8,
                            )
                          : antiField(
                              'captchaButton',
                              anti.captchaType === CaptchaType.imageCaptcha
                                ? '验证提交按钮（XPath）'
                                : '验证按钮（XPath）',
                              '//button[@type="submit"]',
                              anti.captchaType === CaptchaType.imageCaptcha
                                ? '填写提交验证码按钮元素的 XPath。'
                                : '填写验证按钮元素的 XPath，检测到后将自动点击。',
                            )}
                      </View>
                    ) : (
                      <View />
                    )}
                  </EditorAnimatedSection>
                </>
              ) : null}
            </FormSection>
          ) : (
            <FormSection
              title={searchSection ? '搜索规则' : '选集规则'}
              description={
                searchSection
                  ? '定义如何在站点内检索条目'
                  : '定义如何获取播放线路与剧集列表'
              }
              icon={searchSection ? 'search' : 'videoLibraryOutline'}
            >
              <View style={{ gap: 20 }}>
                <ChipPicker
                  label={searchSection ? '搜索规则类型' : '选集规则类型'}
                  value={mode ?? 'xpath'}
                  options={modes}
                  description={
                    mode === 'api'
                      ? '请求接口并从 JSON 响应中提取数据。'
                      : '从网页 HTML 中定位并提取内容。'
                  }
                  onChange={value =>
                    update(
                      searchSection
                        ? { searchMode: value }
                        : { chapterMode: value },
                    )
                  }
                />
                <EditorAnimatedSection activeKey={`${section}:${mode}`}>
                  {mode === 'api' ? (
                    <ApiRuleFields
                      kind={searchSection ? 'search' : 'chapter'}
                      draft={searchSection ? search : chapter}
                      onChange={patch =>
                        searchSection
                          ? setSearch(value => ({ ...value, ...patch }))
                          : setChapter(value => ({ ...value, ...patch }))
                      }
                    />
                  ) : (
                    <View style={{ gap: 20 }}>
                      {searchSection ? (
                        <>
                          <ChipPicker
                            label="搜索请求方法"
                            value={draft.usePost ? 'POST' : 'GET'}
                            options={editorMethods}
                            onChange={method =>
                              update({ usePost: method === 'POST' })
                            }
                          />
                          {field('searchURL', '搜索地址（URL）')}
                          {field('searchList', '搜索结果列表（XPath）')}
                          {field('searchName', '条目名称（XPath）')}
                          {field('searchResult', '条目链接（XPath）')}
                        </>
                      ) : (
                        <>
                          {field('chapterRoads', '播放线路列表（XPath）')}
                          {field('chapterResult', '剧集列表（XPath）')}
                        </>
                      )}
                    </View>
                  )}
                </EditorAnimatedSection>
              </View>
            </FormSection>
          )}
        </View>
      </ScrollView>
      <View
        style={{
          backgroundColor: colors.surface,
          paddingLeft: 16 + (pane ? 0 : safe.left),
          paddingRight: 16 + (pane ? 0 : safe.right),
          paddingTop: 12,
          paddingBottom: 12 + (pane ? 0 : safe.bottom),
        }}
      >
        <View
          style={{
            width: '100%',
            maxWidth: 900,
            alignSelf: 'center',
            flexDirection: 'row',
            gap: 12,
          }}
        >
          <View style={{ flex: 1 }}>
            <MaterialButton
              label={14 * fontScale > 20 ? '测试' : '测试规则'}
              icon="scienceOutline"
              kind="tonal"
              onPress={test}
              disabled={saving}
            />
          </View>
          <View style={{ flex: 1 }}>
            <MaterialButton
              label={saving ? '保存中' : '保存'}
              icon="check"
              onPress={save}
              busy={saving}
            />
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
