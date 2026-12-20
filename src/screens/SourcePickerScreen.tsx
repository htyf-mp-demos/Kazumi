import { showSourceMessage } from '@/services/source-toast';
import { historyKind } from '@/utils/history';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Linking } from 'react-native';
import {
  CommonActions,
  StackActions,
  useIsFocused,
  useNavigation,
  useRoute,
  type RouteProp,
} from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import {
  BottomSheetModalProvider,
  BottomSheetScrollView,
} from '@gorhom/bottom-sheet';
import { useCollector, type PluginRule } from '@/collector';
import type { SearchItem } from '@/collector/models/search-item';
import { SourcePickerSheet } from '@/components/SourcePickerSheet';
import {
  SourceSearchGroupView,
  type SourceDisplay,
  type SourceGroupState,
} from '@/components/SourceSearchGroupView';
import {
  SourceAliasDialog,
  SourceKeywordDialog,
} from '@/components/SourceAliasDialogs';

import { useSourceDialogTasks } from '@/hooks/useSourceDialogTasks';
import { PageOverlay } from '@/components/PageOverlay';
import { SourceSearchSession } from '@/services/source-search';
import { sourceTrim } from '@/utils/source-string';
import { sourceQueryComponent } from '@/collector/http/source-dio-wire';
import {
  SourceCaptchaFlow,
  type SourceCaptchaFlowOptions,
} from '@/services/source-captcha-flow';
import { usePluginStore } from '@/stores/plugin-store';
import { useCollectStore } from '@/stores/collect-store';
import { useHistoryStore } from '@/stores/history-store';
import { log } from '@/services/logger';
import type { RootStackParamList } from '@/navigation/types';
import { SourceMenu } from '@/components/SourceGroupMenu';

/** Source SourceSheet: configured groups, independent searches and retained modal state. */
export function SourcePickerScreen() {
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>(),
    route = useRoute<RouteProp<RootStackParamList, 'SourcePicker'>>(),
    focused = useIsFocused();
  const { bangumi } = route.params,
    { getRuleEngine } = useCollector();
  const rules = usePluginStore(state => state.installedRules),
    rulesRef = useRef(rules);
  rulesRef.current = rules;
  const [keyword] = useState(bangumi.nameCn || bangumi.name);
  const currentGroups = useRef(new Map<string, SourceGroupState>());
  const [groups, setGroups] = useState(currentGroups.current);
  const [display, setDisplay] = useState(() => new Map<string, SourceDisplay>());
  const handledExpansion = useRef(false),
    session = useRef<SourceSearchSession | null>(null);
  const itemRef = useRef(bangumi),
    alive = useRef(true);
  const [aliases, setAliases] = useState(bangumi.aliases ?? []);
  const [keywordRule, setKeywordRule] = useState<string | null>(null),
    [aliasRule, setAliasRule] = useState<string | null>(null);
  const dialogs = useSourceDialogTasks(nav);
  const scroll = useRef<React.ComponentRef<typeof BottomSheetScrollView>>(null),
    headers = useRef(new Map<string, number>());
  useEffect(() => {
    alive.current = true;
    const engine = getRuleEngine();
    const search = new SourceSearchSession(
      (rule, word, signal) => engine.search(rule, word, signal),
      group => {
        const next = new Map(currentGroups.current).set(group.pluginName, group);
        currentGroups.current = next;
        setGroups(next);
        if (
          group.status === 'success' &&
          group.response?.data.length &&
          rulesRef.current.some(rule => rule.name === group.pluginName) &&
          !handledExpansion.current
        ) {
          handledExpansion.current = true;
          setDisplay(previous => new Map(previous).set(group.pluginName, 'preview'));
        }
      },
    );
    session.current = search;
    void search.queryAll(rulesRef.current, keyword);
    return () => {
      alive.current = false;
      search.dispose();
    };
  }, [getRuleEngine, keyword]);
  useEffect(() => {
    const names = new Set(rules.map(rule => rule.name));
    for (const name of headers.current.keys()) {
      if (!names.has(name)) headers.current.delete(name);
    }
    setDisplay(previous => {
      const remaining = [...previous].filter(([name]) => names.has(name));
      return remaining.length === previous.size ? previous : new Map(remaining);
    });
  }, [rules]);
  const query = (name: string, value = groups.get(name)?.keyword ?? keyword) => {
    const rule = rulesRef.current.find(entry => entry.name === name),
      trimmed = sourceTrim(value);
    if (alive.current && rule && trimmed)
      void session.current?.query(rule, trimmed);
  };
  const canInteract = (name: string) =>
    alive.current && nav.isFocused() &&
    rulesRef.current.some(rule => rule.name === name);
  const retry = (name: string) => {
    if (canInteract(name)) query(name);
  };
  const editKeyword = (name: string) => {
    if (canInteract(name)) setKeywordRule(name);
  };
  const captcha = useRef<SourceCaptchaFlow | null>(null);
  const captchaHandlers = useRef<
    Pick<SourceCaptchaFlowOptions, 'verified' | 'cancelled'>
  >({ verified: () => {}, cancelled: () => {} });
  captchaHandlers.current = {
    verified: (rule, html) => {
      if (!alive.current) return;
      const current = rulesRef.current.find(entry => entry.name === rule.name);
      const response = current
        ? getRuleEngine().tryParseHarvestedSearch(current, html)
        : null;
      if (
        session.current?.applyHarvested(
          rule,
          groups.get(rule.name)?.keyword ?? keyword,
          response,
        )
      ) {
        showSourceMessage('验证成功');
        return;
      }
      void captcha.current?.showSuccess(rule.name, () => query(rule.name));
    },
    cancelled: rule => {
      if (alive.current) query(rule.name);
    },
  };
  useEffect(() => {
    const flow = new SourceCaptchaFlow({
      verified: (rule, html) => captchaHandlers.current.verified(rule, html),
      cancelled: rule => captchaHandlers.current.cancelled(rule),
    });
    captcha.current = flow;
    return () => {
      flow.dispose();
      if (captcha.current === flow) captcha.current = null;
    };
  }, []);
  const saveAliases = (values: string[]) => {
    const next = { ...itemRef.current, aliases: values };
    itemRef.current = next;
    setAliases(values);
    nav.setParams({ bangumi: next });
    const state = nav.getState();
    const info = state.routes
      .slice(0, state.index)
      .reverse()
      .find(
        entry =>
          entry.name === 'Info' &&
          (entry.params as RootStackParamList['Info'] | undefined)?.bangumi
            .id === bangumi.id,
      );
    if (info)
      nav.dispatch({
        ...CommonActions.setParams({ bangumi: next }),
        source: info.key,
      });
    useCollectStore.getState().updateAliases(bangumi.id, values);
  };
  const showAliases = (name: string) => {
    if (!canInteract(name)) return;
    if (!aliases.length) {
      showSourceMessage('无可用别名，试试修改检索关键词');
      return;
    }
    setAliasRule(name);
  };
  const browser = async (rule: PluginRule) => {
    if (!canInteract(rule.name)) return;
    const word = groups.get(rule.name)?.keyword ?? keyword;
    const url =
      rule.searchMode === 'api'
        ? rule.baseUrl
        : rule.searchURL.replaceAll('@keyword', () =>
            sourceQueryComponent(word),
          );
    try {
      await Linking.openURL(url);
    } catch (error) {
      log(`SourceSheet: failed to open browser ${String(error)}`, 'warning');
      if (alive.current) showSourceMessage('无法打开浏览器，请稍后重试');
    }
  };
  const verify = (rule: PluginRule) => {
    if (!canInteract(rule.name)) return;
    void captcha.current?.start(rule, groups.get(rule.name)?.keyword ?? keyword);
  };
  const choose = async (rule: PluginRule, group: SourceGroupState, source: SearchItem) => {
    const ownsResult = () =>
      alive.current && rulesRef.current.includes(rule) &&
      currentGroups.current.get(rule.name) === group;
    if (dialogs.isRunning || !ownsResult() || !nav.isFocused()) return;
    await dialogs.run(
      async task => {
        const control = new AbortController();
        const roads = await task.loading({
          message: '正在获取播放列表',
          onCancel: () => control.abort(),
          action: () =>
            getRuleEngine().fetchRoads(rule, source.src, control.signal),
        });
        if (!ownsResult()) return;
        if (!roads.length) throw Error('Empty playlist');
        const history = useHistoryStore
          .getState()
          .items.find(
            entry =>
              entry.bangumi.id === bangumi.id &&
              entry.pluginName === rule.name &&
              historyKind(entry) === 'online',
          );
        const roadIndex = Math.max(
          0,
          Math.min(history?.roadIndex ?? 0, roads.length - 1),
        );
        const episodeIndex = Math.max(
          0,
          Math.min(
            history?.episodeIndex ?? 0,
            roads[roadIndex].data.length - 1,
          ),
        );
        if (!roads[roadIndex].data.length) throw Error('Empty road');
        task.withContext(navigation =>
          navigation.push('Player', {
            bangumi: itemRef.current,
            sourceTitle: source.name,
            sourceUrl: source.src,
            openedFromSourcePicker: true,
            rule,
            roads,
            roadIndex,
            episodeIndex,
            episodeHref: roads[roadIndex].data[episodeIndex],
            pluginName: rule.name,
          }),
        );
      },
      {
        onError: error => {
          if (!ownsResult()) return;
          log(
            `SourceSheet: failed to query playlist ${String(error)}`,
            'warning',
          );
          showSourceMessage('未能获取播放列表，请重试或选择其他结果');
        },
      },
    );
  };
  const setGroupDisplay = (name: string, value: SourceDisplay, anchorHeader = false) => {
    if (!canInteract(name)) return;
    if (anchorHeader) {
      const y = headers.current.get(name);
      if (y !== undefined) scroll.current?.scrollTo({ y, animated: false });
    }
    handledExpansion.current = true;
    setDisplay(previous => new Map(previous).set(name, value));
  };
  const snapshots = rules.map(
    rule =>
      groups.get(rule.name) ??
      ({
        pluginName: rule.name,
        keyword,
        status: 'pending',
      } as SourceGroupState),
  );
  const pending = snapshots.filter(group => group.status === 'pending').length,
    resultCount = snapshots.reduce(
      (sum, group) =>
        sum +
        (group.status === 'success' ? (group.response?.data.length ?? 0) : 0),
      0,
    );
  const close = useCallback(() => {
    if (nav.isFocused()) {
      nav.goBack();
      return;
    }
    // A native dismissal can finish after another route covers this sheet.
    const state = nav.getState();
    if (state.routes.some(entry => entry.key === route.key))
      nav.dispatch({ ...StackActions.pop(1), source: route.key, target: state.key });
  }, [nav, route.key]);
  return (
    <BottomSheetModalProvider>
      <SourcePickerSheet
        visible
        active={focused}
        description={
          pending
            ? `检索中 ${rules.length - pending}/${rules.length} · ${resultCount} 个结果`
            : `${rules.length} 个来源 · ${resultCount} 个结果`
        }
        onClose={close}
      >
        <BottomSheetScrollView
          ref={scroll}
          style={{ flex: 1 }}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 24, paddingBottom: 24 }}
        >
          {snapshots.map((group, index) => {
            const rule = rules[index],
              name = rule.name;
            return (
              <SourceSearchGroupView
                key={name}
                group={group}
                defaultKeyword={keyword}
                display={display.get(name) ?? 'collapsed'}
                onHeaderLayout={y => {
                  headers.current.set(name, y);
                }}
                menu={
                  <SourceMenu
                    focused={focused}
                    name={name}
                    onSearch={() => editKeyword(name)}
                    onAlias={() => showAliases(name)}
                    onRetry={() => retry(name)}
                    onBrowser={() => void browser(rule)}
                  />
                }
                onDisplay={value => setGroupDisplay(name, value)}
                onSearch={() => editKeyword(name)}
                onAlias={() => showAliases(name)}
                onRetry={() => retry(name)}
                onVerify={() => verify(rule)}
                onBrowser={() => void browser(rule)}
                onPlay={source => void choose(rule, group, source)}
                onCollapseFooter={() => setGroupDisplay(name, 'collapsed', true)}
              />
            );
          })}
        </BottomSheetScrollView>
      </SourcePickerSheet>
      {focused && keywordRule ? (
        <PageOverlay>
          <SourceKeywordDialog
            key={keywordRule}
            sourceName={keywordRule}
            initialKeyword={groups.get(keywordRule)?.keyword ?? keyword}
            onClose={() => setKeywordRule(null)}
            onSubmit={word => {
              if (!aliases.includes(word)) saveAliases([...aliases, word]);
              query(keywordRule, word);
              setKeywordRule(null);
            }}
          />
        </PageOverlay>
      ) : null}
      {focused && aliasRule ? (
        <PageOverlay>
          <SourceAliasDialog
            sourceName={aliasRule}
            aliases={aliases}
            onClose={() => setAliasRule(null)}
            onSelect={word => {
              query(aliasRule, word);
              setAliasRule(null);
            }}
            onDelete={index => {
              const values = aliases.filter(
                (_, position) => position !== index,
              );
              saveAliases(values);
              if (!values.length) setAliasRule(null);
            }}
          />
        </PageOverlay>
      ) : null}
    </BottomSheetModalProvider>
  );
}
