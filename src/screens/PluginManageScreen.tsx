import {
  showRuleAddDialog,
  showRuleImportDialog,
  showRuleShareDialog,
  showRuleBundleEntryDialog,
  confirmRuleDeletion,
} from '@/components/SourceRuleDialogs';
import {
  sourcePluginController,
  ensurePluginCatalog,
} from '@/stores/plugin-catalog-store';
import {
  updateAllPluginsWithFeedback,
  updatePluginWithFeedback,
  reorderPluginWithFeedback,
} from '@/services/source-plugin-actions';
import { showSourceMessage } from '@/services/source-toast';
import { importRuleDirectoryWithFeedback, importRuleFileWithFeedback } from '@/services/source-plugin-import-actions';
import { ruleMatchesQuery, ruleSearchQuery } from '@/utils/source-plugin-list';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, BackHandler, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import Clipboard from '@react-native-clipboard/clipboard';
import { createEmptyPluginRule, type PluginRule } from '@/collector';
import { Page } from '@/components/Ui';
import { HeaderAction } from '@/components/HeaderAction';
import { AppText as Text } from '@/components/AppText';
import { AppIcon } from '@/components/AppIcon';
import { RuleCard, type MenuAnchor } from '@/components/RuleCard';
import {
  MaterialButton,
  MaterialChip,
  MaterialMenu,
  RulePageIntro,
} from '@/components/MaterialUi';
import { usePluginStore } from '@/stores/plugin-store';
import { sourcePluginValidity } from '@/services/source-plugin-validity';
import { materialShapes } from '@/content/material-shapes';
import Svg, { Path } from 'react-native-svg';
import { colors, useThemeColors } from '@/theme/colors';
import type { RootStackParamList } from '@/navigation/types';

/** Source PluginViewPage: intro, catalog filter, reorder, selection, card menu, and source dialogs. */
export function PluginManageScreen() {
  useThemeColors();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>(),
    store = usePluginStore();
  const [searchFocused, setSearchFocused] = useState(false);
  const [catalogFailed, setCatalogFailed] = useState(false);
  const [query, setQuery] = useState(''),
    [updatesOnly, setUpdatesOnly] = useState(false);
  const [updating, setUpdating] = useState(false),
    [updatingNames, setUpdatingNames] = useState(new Set<string>());
  const batchRunning = useRef(false),
    updatingRef = useRef(new Set<string>()),
    live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const [selecting, setSelecting] = useState(false),
    [selected, setSelected] = useState<Set<string>>(new Set());
  const [deletingBusy, setDeletingBusy] = useState(false);
  const deletingRef = useRef<'confirming' | 'saving' | null>(null);
  const [menu, setMenu] = useState<{
    rule: PluginRule;
    anchor: MenuAnchor;
  } | null>(null);
  const [drag, setDrag] = useState<{
      name: string;
      index: number;
      hover: number;
    } | null>(null),
    dragState = useRef<typeof drag>(null),
    translation = useRef(new Animated.Value(0)).current;
  const layouts = useRef(new Map<string, { y: number; height: number }>());
  const leaveSelection = useCallback(() => {
    setSelecting(false);
    setSelected(new Set());
  }, []);
  useEffect(() => {
    void ensurePluginCatalog()
      .then(() => {
        if (live.current) setCatalogFailed(false);
      })
      .catch(() => {
        if (live.current) setCatalogFailed(true);
      });
  }, []);
  useEffect(() => {
    if (!selecting) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      leaveSelection();
      return true;
    });
    const off = nav.addListener('beforeRemove', event => {
      event.preventDefault();
      leaveSelection();
    });
    return () => {
      sub.remove();
      off();
    };
  }, [leaveSelection, nav, selecting]);
  const toggle = (name: string) =>
    setSelected(old => {
      const next = new Set(old);
      if (!next.delete(name)) next.add(name);
      return next;
    });
  const canUpdate = (rule: PluginRule) =>
    sourcePluginController.updateStatus(rule) === 'updatable';
  const visible = store.installedRules.filter(
    r =>
      ruleMatchesQuery(query, r.name, r.baseUrl) &&
      (!updatesOnly || canUpdate(r)),
  );
  const reorderable = !ruleSearchQuery(query) && !updatesOnly && !selecting;
  const add = async () => {
    const source = await showRuleAddDialog();
    if (!live.current || !source) return;
    switch (source) {
      case 'catalog':
        nav.navigate('PluginShop');
        break;
      case 'create':
        nav.navigate('PluginEditor', {
          rule: createEmptyPluginRule(),
          previousName: '',
        });
        break;
      case 'file':
        await importRuleFileWithFeedback();
        break;
      case 'folder':
        await importRuleDirectoryWithFeedback(showRuleBundleEntryDialog);
        break;
      case 'clipboard': {
        let text = '';
        try {
          text = await Clipboard.getString();
        } catch {}
        if (live.current) await showRuleImportDialog(text);
        break;
      }
    }
  };
  const update = async (rule?: PluginRule) => {
    if (rule) {
      if (batchRunning.current || updatingRef.current.has(rule.name)) return;
      updatingRef.current.add(rule.name);
      setUpdatingNames(new Set(updatingRef.current));
      try {
        await ensurePluginCatalog();
        const status = sourcePluginController.updateStatus(rule);
        if (status === 'updatable')
          await updatePluginWithFeedback(rule.name, false);
        else
          showSourceMessage(
            status === 'notInCatalog'
              ? '规则仓库中没有当前规则'
              : '规则已是最新',
          );
      } catch {
        showSourceMessage('检查规则更新失败');
      } finally {
        updatingRef.current.delete(rule.name);
        if (live.current) setUpdatingNames(new Set(updatingRef.current));
      }
    } else {
      if (batchRunning.current) return;
      batchRunning.current = true;
      setUpdating(true);
      try {
        await updateAllPluginsWithFeedback(true);
      } finally {
        batchRunning.current = false;
        if (live.current) {
          setUpdating(false);
          setCatalogFailed(!sourcePluginController.isCatalogFresh);
        }
      }
    }
  };
  const reorder = reorderPluginWithFeedback;
  const requestDelete = async (values: string[]) => {
    if (deletingRef.current || values.length === 0) return;
    deletingRef.current = 'confirming';
    setDeletingBusy(true);
    const names = new Set(values);
    const confirmed = await confirmRuleDeletion(names);
    if (!live.current) return;
    if (!confirmed) {
      deletingRef.current = null;
      setDeletingBusy(false);
      return;
    }
    deletingRef.current = 'saving';
    try {
      await sourcePluginController.removePlugins(names);
      if (live.current) leaveSelection();
      showSourceMessage(`已删除 ${names.size} 条规则`);
    } catch {
      showSourceMessage('删除规则失败，请重试');
    } finally {
      deletingRef.current = null;
      if (live.current) setDeletingBusy(false);
    }
  };
  const finishDrag = (save: boolean) => {
    const current = dragState.current;
    if (save && current) reorder(current.index, current.hover);
    dragState.current = null;
    setDrag(null);
    translation.setValue(0);
  };
  const dialogOverlay = (
    <>
      <MaterialMenu
        anchor={menu?.anchor ?? null}
        onClose={() => setMenu(null)}
        items={
          menu
            ? [
                {
                  label: '编辑规则',
                  onPress: () =>
                    nav.navigate('PluginEditor', {
                      rule: menu.rule,
                      previousName: menu.rule.name,
                    }),
                },
                {
                  label: '测试规则',
                  onPress: () =>
                    nav.navigate('PluginTest', { rule: menu.rule }),
                },
                {
                  label: '检查更新',
                  disabled: updating,
                  onPress: () => void update(menu.rule),
                },
                {
                  label: '分享规则',
                  onPress: () => {
                    void showRuleShareDialog(menu.rule);
                  },
                },
                { label: '', divider: true },
                {
                  label: '上移',
                  disabled: store.installedRules[0]?.name === menu.rule.name,
                  onPress: () => {
                    const i = store.installedRules.findIndex(
                      r => r.name === menu.rule.name,
                    );
                    reorder(i, i - 1);
                  },
                },
                {
                  label: '下移',
                  disabled:
                    store.installedRules.at(-1)?.name === menu.rule.name,
                  onPress: () => {
                    const i = store.installedRules.findIndex(
                      r => r.name === menu.rule.name,
                    );
                    reorder(i, i + 1);
                  },
                },
                { label: '', divider: true },
                {
                  label: '删除规则',
                  danger: true,
                  disabled: deletingBusy,
                  onPress: () => requestDelete([menu.rule.name]),
                },
              ]
            : []
        }
      />
    </>
  );
  return (
    <Page
      settingsPane
      centerTitle={false}
      title={selecting ? `已选择 ${selected.size} 条` : '规则管理'}
      backIcon={selecting ? 'close' : undefined}
      backLabel={selecting ? '退出多选' : '返回'}
      onBack={selecting ? leaveSelection : undefined}
      contentStyle={{
        maxWidth: 1000,
        paddingTop: 12,
        paddingBottom: 24,
        gap: 0,
      }}
      right={
        <HeaderAction
          label={selecting ? '删除所选规则' : '批量选择'}
          icon={selecting ? 'delete' : 'checklist'}
          disabled={selecting && (!selected.size || deletingBusy)}
          onPress={() =>
            selecting
              ? selected.size && requestDelete([...selected])
              : setSelecting(true)
          }
        />
      }
      overlay={dialogOverlay}
    >
      <RulePageIntro
        title="我的规则"
        description="管理你的番剧来源。拖动调整搜索顺序，点按规则进行编辑。"
        icon="extension"
      >
        <MaterialButton
          icon="add"
          label="添加规则"
          onPress={() => void add()}
        />
        <MaterialButton
          kind="tonal"
          icon="repository"
          label="规则仓库"
          onPress={() => nav.navigate('PluginShop')}
        />
      </RulePageIntro>
      <View style={{ height: 20 }} />
      <View
        style={{
          minHeight: 60,
          paddingHorizontal: 16,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          backgroundColor: colors.surfaceHighest,
          borderRadius: 16,
        }}
      >
        <AppIcon name="search" size={24} />
        <TextInput
          accessibilityLabel="搜索名称或站点"
          placeholder="搜索名称或站点"
          placeholderTextColor={colors.textSecondary}
          value={query}
          onChangeText={setQuery}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          autoCorrect={false}
          autoCapitalize="none"
          style={{
            flex: 1,
            color: colors.text,
            fontFamily: 'MI_Sans_Regular',
            fontSize: 16,
            lineHeight: 24,
            paddingVertical: 18,
          }}
        />
        {query ? (
          <HeaderAction
            label="清除搜索"
            icon="close"
            onPress={() => setQuery('')}
          />
        ) : null}
        {searchFocused ? (
          <View
            pointerEvents="none"
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              borderWidth: 2,
              borderColor: colors.primary,
              borderRadius: 16,
            }}
          />
        ) : null}
      </View>
      <View
        style={{
          marginTop: 12,
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          columnGap: 8,
          rowGap: 4,
        }}
      >
        <MaterialChip
          label={`全部 ${store.installedRules.length}`}
          selected={!updatesOnly}
          onPress={() => setUpdatesOnly(false)}
        />
        <MaterialChip
          label={`可更新 ${store.installedRules.filter(canUpdate).length}`}
          selected={updatesOnly}
          onPress={() => setUpdatesOnly(old => !old)}
        />
        <MaterialButton
          kind="text"
          icon="sync"
          iconSize={20}
          label={updating ? '正在更新' : '更新全部'}
          busy={updating}
          disabled={updating || updatingNames.size > 0}
          onPress={() => void update()}
        />
        {selecting ? (
          <MaterialButton
            kind="text"
            label={
              visible.length && visible.every(r => selected.has(r.name))
                ? '取消全选'
                : '全选当前列表'
            }
            onPress={() =>
              setSelected(old => {
                const next = new Set(old);
                const remove = visible.every(r => next.has(r.name));
                for (const r of visible) {
                  if (remove) next.delete(r.name);
                  else next.add(r.name);
                }
                return next;
              })
            }
          />
        ) : null}
      </View>
      {catalogFailed ? (
        <Text
          style={{
            paddingVertical: 8,
            fontSize: 12,
            lineHeight: 16,
            color: colors.textSecondary,
          }}
        >
          暂时无法检查更新，已安装的规则仍可使用。
        </Text>
      ) : null}
      <View style={{ height: 8 }} />
      <View>
        {visible.map((rule, index) => {
          const origin = drag ? layouts.current.get(drag.name) : undefined;
          const step = (origin?.height ?? 100) + 8;
          const shift =
            drag && rule.name !== drag.name
              ? drag.hover > drag.index &&
                index > drag.index &&
                index <= drag.hover
                ? -step
                : drag.hover < drag.index &&
                    index >= drag.hover &&
                    index < drag.index
                  ? step
                  : 0
              : 0;
          return (
            <RuleCard
              key={rule.name}
              rule={rule}
              selected={selected.has(rule.name)}
              selecting={selecting}
              updatable={canUpdate(rule)}
              searchValid={sourcePluginValidity.isSearchValid(rule.name)}
              updating={updatingNames.has(rule.name)}
              onPress={() =>
                selecting
                  ? toggle(rule.name)
                  : nav.navigate('PluginEditor', {
                      rule,
                      previousName: rule.name,
                    })
              }
              onLongPress={() => {
                setSelecting(true);
                setSelected(old => new Set([...old, rule.name]));
              }}
              onMenu={anchor => setMenu({ rule, anchor })}
              onLayout={event =>
                layouts.current.set(rule.name, event.nativeEvent.layout)
              }
              translation={drag?.name === rule.name ? translation : undefined}
              shift={shift}
              drag={
                reorderable
                  ? {
                      start: () => {
                        const next = { name: rule.name, index, hover: index };
                        dragState.current = next;
                        setDrag(next);
                      },
                      move: dy => {
                        translation.setValue(dy);
                        const current = dragState.current;
                        if (!current) return;
                        const rect = layouts.current.get(current.name);
                        if (!rect) return;
                        const center = rect.y + rect.height / 2 + dy;
                        let hover = current.index;
                        if (dy > 0) {
                          for (
                            let i = current.index + 1;
                            i < visible.length;
                            i++
                          ) {
                            const row = layouts.current.get(visible[i].name);
                            if (row && center > row.y + row.height / 2)
                              hover = i;
                          }
                        } else {
                          for (let i = current.index - 1; i >= 0; i--) {
                            const row = layouts.current.get(visible[i].name);
                            if (row && center < row.y + row.height / 2)
                              hover = i;
                          }
                        }
                        const next = { ...current, hover };
                        dragState.current = next;
                        setDrag(next);
                      },
                      finish: () => finishDrag(true),
                      cancel: () => finishDrag(false),
                    }
                  : undefined
              }
            />
          );
        })}
      </View>
      {!visible.length ? (
        <View
          style={{
            paddingHorizontal: 24,
            paddingVertical: 40,
            alignItems: 'center',
            gap: 24,
          }}
        >
          <View
            style={{
              width: 88,
              height: 88,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Svg
              width={88}
              height={88}
              viewBox="0 0 1 1"
              style={{ position: 'absolute' }}
            >
              <Path
                d={materialShapes.cookie}
                fill={colors.secondaryContainer}
              />
            </Svg>
            <AppIcon
              name={store.installedRules.length ? 'search' : 'extension'}
              size={36}
              color={colors.onSecondaryContainer}
            />
          </View>
          <Text
            style={{
              fontSize: 22,
              lineHeight: 28,
              fontWeight: '700',
              textAlign: 'center',
              color: colors.text,
            }}
          >
            {!store.installedRules.length
              ? '还没有安装规则'
              : updatesOnly && !query
                ? '没有可更新的规则'
                : '没有符合条件的规则'}
          </Text>
          {store.installedRules.length ? (
            <MaterialButton
              kind="tonal"
              label="显示全部规则"
              onPress={() => {
                setQuery('');
                setUpdatesOnly(false);
              }}
            />
          ) : null}
        </View>
      ) : null}
    </Page>
  );
}
