import URLParse from 'url-parse';
import { ruleModeSummary } from '@/utils/rule-editor';
import { showSourceMessage } from '@/services/source-toast';
import { KeyboardAvoidingView, Platform, ScrollView, View } from 'react-native';
import { useRoute, type RouteProp } from '@react-navigation/native';
import { useCollector } from '@/collector';
import { Page } from '@/components/Ui';
import { FlutterText as Text } from '@/components/FlutterText';
import { AppIcon } from '@/components/AppIcon';
import { MaterialButton } from '@/components/MaterialUi';
import {
  RuleTestCode,
  RuleTestDiagnostics,
  RuleTestEmpty,
  RuleTestIcon,
  RuleTestKeyword,
  RuleTestStage,
} from '@/components/RuleTestPanels';
import { colors, useThemeColors } from '@/theme/colors';
import { useRuleTestSession } from '@/services/rule-test-session';
import { FlutterLinearProgress } from '@/components/FlutterLinearProgress';
import type { RootStackParamList } from '@/navigation/types';

/** Flutter PluginTestPage: three stages, reset/stop semantics and bounded response/road viewports. */
export function PluginTestScreen() {
  useThemeColors();
  const { rule } =
    useRoute<RouteProp<RootStackParamList, 'PluginTest'>>().params;
  const { getRuleEngine } = useCollector();
  const s = useRuleTestSession(rule, getRuleEngine);

  const hasRaw = Boolean(s.search?.raw),
    hasData = Boolean(s.search?.response.data.length),
    hasRoads = Boolean(s.roads?.roads.length);
  const skipped = (messages: string[] | undefined) =>
    messages?.length ? `，跳过 ${messages.length} 条` : '';
  const searchSubtitle =
    s.busy && !hasRaw
      ? '正在请求站点…'
      : !hasRaw
        ? s.hasRun
          ? '没有收到响应'
          : '等待开始'
        : `${rule.scriptSource || rule.searchMode === 'api' ? 'JSON' : 'HTML'}长度：${s.search!.raw.length} 字符`;
  const parseSubtitle =
    s.busy && !hasRaw
      ? '等待搜索响应'
      : !hasRaw
        ? s.hasRun
          ? '等待有效响应'
          : '等待开始'
        : !hasData
          ? '未解析到结果'
          : `解析到 ${s.search!.response.data.length} 条结果${skipped(s.search?.diagnostics)}`;
  const chapterSubtitle = !s.hasRun
    ? '等待开始'
    : s.busy
      ? hasData
        ? '正在获取播放线路…'
        : '等待搜索结果'
      : !hasData
        ? '等待有效搜索结果'
        : !s.needChapter
          ? '无需解析章节'
          : !s.roads
            ? '未获取章节数据'
            : `获取到 ${s.roads.roads.length} 个播放线路${skipped(s.roads.diagnostics)}`;
  return (
    // Source Scaffold resizes around the keyboard; only the test page's own
    // content shrinks, keeping its header in place and nested panels reachable.
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <Page
        settingsPane
        title="规则测试"
        actionInset={0}
        contentStyle={{ gap: 0, paddingTop: 12, maxWidth: 932 }}
        right={
          <View style={{ paddingRight: 8 }}>
            <RuleTestIcon
              label="重置测试"
              icon="restartAlt"
              onPress={s.reset}
            />
          </View>
        }
      >
        <View
          style={{
            padding: 24,
            borderRadius: 32,
            backgroundColor: colors.primarySoft,
          }}
        >
          <View
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16 }}
          >
            <Text
              variant="headlineMedium"
              style={{
                flex: 1,
                fontWeight: '700',
                color: colors.onPrimaryContainer,
              }}
            >
              {rule.name}
            </Text>
            <AppIcon
              name="scienceOutline"
              size={32}
              color={colors.onPrimaryContainer}
            />
          </View>
          <Text
            variant="bodyMedium"
            style={{ marginTop: 8, color: colors.onPrimaryContainer }}
          >
            {rule.scriptSource
              ? 'JavaScript'
              : ruleModeSummary(
                  rule.searchMode,
                  rule.chapterMode,
                  URLParse(rule.baseUrl).hostname,
                )}
          </Text>
        </View>
        <View style={{ height: 20 }} />
        <View
          style={{
            padding: 20,
            borderRadius: 28,
            backgroundColor: colors.surface,
          }}
        >
          <Text
            variant="titleLarge"
            style={{ color: colors.text, fontWeight: '600' }}
          >
            试着搜索一部番剧
          </Text>
          <Text
            variant="bodyMedium"
            style={{ color: colors.textSecondary, marginTop: 6 }}
          >
            选集测试会使用第一条搜索结果。
          </Text>
          <View style={{ height: 24 }} />
          <RuleTestKeyword
            value={s.keyword}
            onChange={s.setKeyword}
            busy={s.busy}
            onSubmit={() => void s.start()}
          />
          <View style={{ height: 16 }} />
          <View style={{ alignSelf: 'flex-end', minWidth: 132 }}>
            <MaterialButton
              label={s.busy ? '停止测试' : '开始测试'}
              icon={s.busy ? 'stopRounded' : 'play'}
              onPress={() => (s.busy ? s.reset() : void s.start())}
            />
          </View>
          {s.busy ? (
            <View style={{ marginTop: 16 }}>
              <FlutterLinearProgress />
            </View>
          ) : null}
        </View>
        {s.error && !s.busy ? (
          <View
            accessibilityRole="alert"
            style={{
              marginTop: 16,
              padding: 12,
              borderRadius: 20,
              backgroundColor: colors.errorContainer,
              flexDirection: 'row',
              alignItems: 'flex-start',
              gap: 12,
            }}
          >
            <AppIcon name="errorOutlinePlain" size={20} color={colors.danger} />
            <View style={{ flex: 1 }}>
              <Text
                variant="bodyMedium"
                style={{ color: colors.onErrorContainer }}
              >
                {s.error}
              </Text>
              <View
                style={{
                  alignSelf: 'flex-start',
                  marginTop: 8,
                  borderRadius: 24,
                  backgroundColor: colors.danger + '1a',
                }}
              >
                <MaterialButton
                  label="重试测试"
                  kind="text"
                  foregroundColor={colors.onErrorContainer}
                  onPress={() => void s.start()}
                  minimumHeight={40}
                />
              </View>
            </View>
          </View>
        ) : null}
        <View style={{ height: 20 }} />
        <RuleTestStage
          key={`1-${s.hasRun}-${hasRaw}`}
          number={1}
          title="搜索请求"
          subtitle={searchSubtitle}
          completed={hasRaw}
          failed={s.hasRun && !s.busy && !hasRaw}
        >
          {s.busy && !hasRaw ? (
            <RuleTestEmpty busy />
          ) : hasRaw ? (
            <RuleTestCode
              text={s.search!.raw}
              json={rule.searchMode === 'api'}
              onNotice={showSourceMessage}
            />
          ) : (
            <RuleTestEmpty text="输入关键词后，点击「开始测试」。" />
          )}
        </RuleTestStage>
        <View style={{ height: 12 }} />
        <RuleTestStage
          key={`2-${s.hasRun}-${hasData}`}
          number={2}
          title="结果解析"
          subtitle={parseSubtitle}
          completed={hasData}
          failed={s.hasRun && !s.busy && hasRaw && !hasData}
        >
          {s.busy && !hasRaw ? (
            <RuleTestEmpty busy />
          ) : !hasRaw ? (
            <RuleTestEmpty text="请先完成搜索请求测试" />
          ) : !hasData ? (
            <RuleTestEmpty error text="未解析到搜索结果" />
          ) : (
            <>
              <RuleTestDiagnostics messages={s.search!.diagnostics} />
              {s.search!.response.data.map((item, i) => (
                <View key={`${i}:${item.src}`}>
                  <View
                    style={{
                      padding: 12,
                      borderRadius: 20,
                      backgroundColor: colors.surfaceHighest,
                      marginBottom: 8,
                    }}
                  >
                    <View
                      style={{ flexDirection: 'row', alignItems: 'center' }}
                    >
                      <Text
                        variant="titleMedium"
                        numberOfLines={2}
                        style={{
                          flex: 1,
                          fontWeight: '500',
                          color: colors.text,
                        }}
                      >{`${i + 1}：${item.name}`}</Text>
                      <RuleTestIcon
                        label={
                          s.fragment === i ? '隐藏匹配片段' : '查看匹配片段'
                        }
                        icon={
                          s.fragment === i ? 'keyboardArrowUp' : 'codePlain'
                        }
                        size={18}
                        disabled={s.busy}
                        color={colors.primary}
                        onPress={() => s.toggleFragment(i)}
                      />
                    </View>
                    <Text
                      variant="bodySmall"
                      style={{ color: colors.textSecondary, marginTop: 8 }}
                    >{`链接：${item.src}`}</Text>
                  </View>
                  {s.fragment === i ? (
                    <View style={{ marginBottom: 8 }}>
                      <RuleTestCode
                        text={s.search!.fragments[i] ?? '无匹配片段'}
                        onNotice={showSourceMessage}
                      />
                    </View>
                  ) : null}
                </View>
              ))}
              <View style={{ height: 8 }} />
            </>
          )}
        </RuleTestStage>
        <View style={{ height: 12 }} />
        <RuleTestStage
          key={`3-${s.hasRun}-${hasRoads}`}
          number={3}
          title="播放线路"
          subtitle={chapterSubtitle}
          completed={hasRoads}
          failed={s.hasRun && !s.busy && hasData && s.needChapter && !hasRoads}
        >
          {!s.needChapter ? (
            <RuleTestEmpty text="未填写章节规则" />
          ) : s.busy ? (
            <RuleTestEmpty busy />
          ) : !hasData ? (
            <RuleTestEmpty text="请先解析到有效结果" />
          ) : !s.roads ? (
            <RuleTestEmpty error text="未获取章节数据" />
          ) : !hasRoads ? (
            <RuleTestEmpty error text="无可用章节" />
          ) : (
            <>
              <RuleTestDiagnostics messages={s.roads.diagnostics} />
              {s.roads.raw ? (
                <View style={{ marginBottom: 12 }}>
                  <RuleTestCode
                    text={s.roads.raw}
                    json={rule.chapterMode === 'api'}
                    onNotice={showSourceMessage}
                  />
                </View>
              ) : null}
              <ScrollView
                nestedScrollEnabled
                style={{ height: 280 }}
                contentContainerStyle={{ padding: 8 }}
              >
                {s.roads.roads.map((road, i) => (
                  <View
                    key={i}
                    style={{
                      padding: 12,
                      backgroundColor: colors.surfaceHighest,
                      borderRadius: 20,
                      marginBottom: 8,
                    }}
                  >
                    <Text
                      variant="titleMedium"
                      style={{ color: colors.text, fontWeight: '500' }}
                    >{`播放线路 ${i + 1}：${road.name}`}</Text>
                    <Text
                      variant="bodySmall"
                      style={{ color: colors.textSecondary, marginTop: 8 }}
                    >{`章节数量：${road.data.length}`}</Text>
                    <ScrollView
                      nestedScrollEnabled
                      style={{ height: 120, marginTop: 8 }}
                    >
                      {road.identifier.map((name, j) => (
                        <Text
                          selectable
                          key={j}
                          variant="bodySmall"
                          style={{ color: colors.text, marginBottom: 6 }}
                        >{`${j + 1}. ${name}\n${road.data[j] ?? ''}`}</Text>
                      ))}
                    </ScrollView>
                  </View>
                ))}
              </ScrollView>
            </>
          )}
        </RuleTestStage>
      </Page>
    </KeyboardAvoidingView>
  );
}
