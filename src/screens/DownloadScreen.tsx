import { showSourceMessage } from '@/services/source-toast';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Platform,
  ScrollView,
  View,
  useWindowDimensions,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import type { StackNavigationProp } from '@react-navigation/stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as FS from '@dr.pogodin/react-native-fs';
import { ScreenHeader } from '@/components/ScreenHeader';
import { SourceState } from '@/components/SourceState';
import { FlutterText } from '@/components/FlutterText';
import { DownloadRecordCard } from '@/components/DownloadRecordCard';
import { MaterialButton, TreeDialog } from '@/components/MaterialUi';
import { PageOverlay } from '@/components/PageOverlay';
import {
  pauseDownload,
  resumeDownload,
  priorityDownload,
  deleteDownload,
  useDownloadStore,
  type DownloadTask,
} from '@/services/download-manager';
import { usePluginStore } from '@/stores/plugin-store';
import { offlinePlaybackParams } from '@/services/history-playback';
import { downloadFilePath } from '@/services/download-file';
import { groupDownloads, type DownloadRecord } from '@/utils/downloads';
import type { RootStackParamList } from '@/navigation/types';
import { colors, useThemeColors } from '@/theme/colors';
import { measureFlutterTextWidth } from '@/services/flutter-font';

/** Canonical DownloadPage: persistent record expansion, per-episode actions and grouped menus. */
export function DownloadScreen() {
  useThemeColors();
  const { fontScale, width } = useWindowDimensions();
  const nav = useNavigation<StackNavigationProp<RootStackParamList>>(),
    safe = useSafeAreaInsets(),
    tasks = useDownloadStore(state => state.tasks),
    rules = usePluginStore(state => state.installedRules),
    records = useMemo(() => groupDownloads(tasks), [tasks]),
    [expanded, setExpanded] = useState<Record<string, boolean>>({}),
    [confirm, setConfirm] = useState<{
      title: string;
      message: string;
      ids: string[];
    } | null>(null),
    [deleteFailed, setDeleteFailed] = useState(false),
    deleting = useRef(false),
    playing = useRef(false),
    live = useRef(true);
  const dialogMessage = confirm?.message ?? '删除下载文件失败，请稍后重试';
  const bodyWidth = Math.ceil(
    measureFlutterTextWidth(
      dialogMessage,
      14 * fontScale,
      400,
      0.25 * fontScale,
    ) ?? 232 * fontScale,
  );
  const dialogWidth = Math.max(
    280,
    bodyWidth + 48,
    Math.ceil(
      measureFlutterTextWidth(confirm?.title ?? '删除失败', 24 * fontScale) ??
        96 * fontScale,
    ) + 48,
  );
  useEffect(
    () => () => {
      live.current = false;
    },
    [],
  );
  useEffect(
    () =>
      setExpanded(previous =>
        Object.fromEntries(
          records.map(record => [
            record.key,
            previous[record.key] ??
              record.episodes.some(task => task.state !== 'complete'),
          ]),
        ),
      ),
    [records],
  );
  useEffect(() => {
    if (!confirm && !deleteFailed) return;
    return nav.addListener('beforeRemove', event => {
      event.preventDefault();
      setConfirm(null);
      setDeleteFailed(false);
    });
  }, [confirm, deleteFailed, nav]);
  async function play(task: DownloadTask) {
    if (playing.current) return;
    playing.current = true;
    try {
      if (!task.localUri || !(await FS.exists(downloadFilePath(task)))) {
        showSourceMessage('本地文件不存在');
        return;
      }
      if (live.current)
        nav.navigate('Player', offlinePlaybackParams(task, tasks, rules));
    } catch {
      if (live.current) showSourceMessage('本地文件不存在');
    } finally {
      playing.current = false;
    }
  }
  function removeEpisode(task: DownloadTask) {
    setConfirm({
      title: '删除下载',
      message: `确定要删除「${task.episodeName || `第${task.episodeIndex + 1}集`}」的下载文件吗？`,
      ids: [task.id],
    });
  }
  function removeRecord(record: DownloadRecord) {
    setConfirm({
      title: '删除全部下载',
      message: `确定要删除「${record.title}」的所有下载文件吗？`,
      ids: record.episodes.map(task => task.id),
    });
  }
  async function removeConfirmed() {
    if (!confirm || deleting.current) return;
    const ids = confirm.ids;
    deleting.current = true;
    setConfirm(null);
    try {
      for (const id of ids) await deleteDownload(id);
    } catch {
      if (live.current) setDeleteFailed(true);
    } finally {
      deleting.current = false;
    }
  }
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenHeader
        title="下载管理"
        showBack
        onBack={() => nav.goBack()}
        centerTitle={Platform.OS === 'ios'}
        titleSize={22}
        titleWeight="400"
        toolbarHeight={56}
      />
      {records.length ? (
        <FlatList
          data={records}
          keyExtractor={record => record.key}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: 16 + safe.bottom,
          }}
          renderItem={({ item: record }) => {
            const open =
              expanded[record.key] ??
              record.episodes.some(task => task.state !== 'complete');
            return (
              <DownloadRecordCard
                record={record}
                expanded={open}
                onToggle={() =>
                  setExpanded(old => ({ ...old, [record.key]: !open }))
                }
                onResumeAll={() => {
                  for (const task of record.episodes)
                    if (['paused', 'failed', 'queued'].includes(task.state))
                      resumeDownload(task.id);
                  showSourceMessage('已开始恢复下载');
                }}
                onDeleteAll={() => removeRecord(record)}
                onPlay={task => void play(task)}
                onPause={pauseDownload}
                onResume={resumeDownload}
                onPriority={id => {
                  priorityDownload(id);
                  showSourceMessage('已插队优先下载');
                }}
                onDelete={removeEpisode}
              />
            );
          }}
        />
      ) : (
        <ScrollView
          contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
        >
          <SourceState icon="download" title="还没有下载记录" />
        </ScrollView>
      )}
      {confirm || deleteFailed ? (
        <PageOverlay>
          <TreeDialog
            visible
            dialogWidth={dialogWidth}
            title={confirm?.title ?? '删除失败'}
            inset={40}
            sourceActionsPadding
            onClose={() => {
              setConfirm(null);
              setDeleteFailed(false);
            }}
            actions={
              <>
                {confirm ? (
                  <View style={{ minHeight: 48, justifyContent: 'center' }}>
                    <MaterialButton
                      kind="text"
                      minimumHeight={40}
                      foregroundColor={colors.outline}
                      label="取消"
                      onPress={() => setConfirm(null)}
                    />
                  </View>
                ) : null}
                <View style={{ minHeight: 48, justifyContent: 'center' }}>
                  <MaterialButton
                    kind="text"
                    minimumHeight={40}
                    label={confirm ? '删除' : '确定'}
                    danger={Boolean(confirm)}
                    onPress={() =>
                      confirm ? void removeConfirmed() : setDeleteFailed(false)
                    }
                  />
                </View>
              </>
            }
          >
            <FlutterText
              variant="bodyMedium"
              intrinsic={bodyWidth <= Math.min(dialogWidth, width - 80) - 48}
              style={{ color: colors.textSecondary }}
            >
              {dialogMessage}
            </FlutterText>
          </TreeDialog>
        </PageOverlay>
      ) : null}
    </View>
  );
}
