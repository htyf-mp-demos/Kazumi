import { useSettingsStore } from '@/stores/settings-store';
import { useCollectStore } from '@/stores/collect-store';
import { log } from '@/services/logger';
import { performSourceHistorySync } from '@/services/source-history-sync-service';
import {
  decodeSourceCollectFile,
  decodeSourceCollectChangesFile,
  encodeSourceCollectFile,
  encodeSourceCollectChangesFile,
  mergeSourceWebdavCollect,
} from '@/utils/source-collect-file';
import { sourceTrim } from '@/utils/source-string';
import { sourceDavClient } from '@/services/source-webdav-client';
import {
  SourceDavTransport,
  sameSourceDavServer,
  type SourceDavBody,
} from '@/services/source-webdav-transport';
import {
  getSourceShieldDeviceId,
  mergeSourceShieldState,
} from '@/services/source-shield-repository';
import {
  decodeSourceShield,
  encodeSourceShield,
  mergeSourceShield,
  type SourceShieldState,
  isSourceShieldDeviceFile,
} from '@/utils/source-shield';

function config() {
  const s = useSettingsStore.getState().settings;
  const url = sourceTrim(s.webDavURL).replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(url)) {
    throw new Error('请填写有效 WebDAV HTTP(S) 地址');
  }
  return {
    url,
    user: s.webDavUsername,
    password: s.webDavPassword,
  };
}
type Server = ReturnType<typeof config>;
let initializedServer: Server | null = null;
let client: SourceDavTransport | null = null;
const sameServer = sameSourceDavServer;
function session(server: Server, reset = false) {
  if (reset || !client || !sameServer(client.server, server))
    client = new SourceDavTransport(server);
  return client;
}
function request(
  path: string,
  method: string,
  body?: SourceDavBody,
  extra: Record<string, string> = {},
  server = config(),
) {
  return session(server).request(path, method, body, extra);
}
export function webdavInitialized() {
  try {
    return (
      initializedServer !== null && sameServer(initializedServer, config())
    );
  } catch {
    return false;
  }
}
async function ping(server: Server) {
  // Installed webdav_client1.2.2 Client.ping uses OPTIONS, accepting200 only.
  const res = await request('/', 'OPTIONS', undefined, { Depth: '0' }, server);
  if (res.status !== 200) {
    throw new Error(`WebDAV 连接失败 HTTP ${res.status}`);
  }
}
async function initialize() {
  initializedServer = null;
  const server = config();
  session(server, true);
  await ping(server);
  await sourceDavClient(
    (path, method, body, headers) =>
      request(path, method, body, headers, server),
    server.url,
  ).ensureDirectory('/kazumiSync');
  if (!sameServer(server, config()))
    throw new Error('服务器配置已改变，连接已取消');
  initializedServer = server;
}
/** Source init tests OPTIONS and ensures /kazumiSync. No business data is sent.
 * Collection uses Source Hive; history uses Source snapshots/per-device JSONL. */
export function initWebdav() {
  return runExclusive(initialize);
}
export function pingWebdav() {
  return runExclusive(() => ping(config()));
}
export function isWebdavHistorySyncing() {
  return flights.has('history');
}
export const testWebdav = initWebdav;
export function setWebdavEnabled(enabled: boolean) {
  return runExclusive(async () => {
    if (enabled && !webdavInitialized()) await initialize();
    const set = useSettingsStore.getState().set;
    if (!enabled) {
      set('webDavEnableHistory', false);
      set('webDavEnableCollect', false);
      set('webDavEnableDanmakuShield', false);
    }
    set('webDavEnable', enabled);
  });
}
type WebdavSyncOptions = {
  collectOnly?: boolean;
  uploadOnly?: boolean;
  scope?: 'history' | 'shield';
};
let queue: Promise<unknown> = Promise.resolve();
const flights = new Map<string, Promise<void>>();
function runExclusive<T>(action: () => Promise<T>): Promise<T> {
  const job = queue.then(action, action);
  queue = job.catch(() => undefined);
  return job;
}
/** Every history entry point shares one in-flight operation, including a
 * request queued behind a shield/collection pass. */
export function syncSourceWebdavHistory(): Promise<void> {
  const existing = flights.get('history');
  if (existing) return existing;
  const job = runExclusive(async () => {
    if (!webdavInitialized()) await initialize();
    const server = config();
    const same = () => {
      if (!sameServer(server, config()))
        throw Error('服务器配置已改变，同步已取消');
    };
    const dav = sourceDavClient((path, method, body, headers) => {
      same();
      return request(path, method, body, headers, server);
    }, server.url);
    await performSourceHistorySync(dav, same);
  })
    .catch(error => {
      log(`WebDav: history sync failed: ${String(error)}`, 'error');
      throw error;
    })
    .finally(() => flights.delete('history'));
  flights.set('history', job);
  return job;
}
export function syncWebdav(options: WebdavSyncOptions = {}): Promise<void> {
  if (options.scope === 'shield') return syncSourceWebdavShield();
  if (options.collectOnly) return syncSourceWebdavCollect(!!options.uploadOnly);
  if (options.scope === 'history') return syncSourceWebdavHistory();
  return (async () => {
    const s = useSettingsStore.getState().settings;
    if (!s.webDavEnable) throw Error('请先启用 WebDAV');
    if (
      !s.webDavEnableHistory &&
      !s.webDavEnableCollect &&
      !s.webDavEnableDanmakuShield
    )
      throw Error('请选择同步内容');
    if (s.webDavEnableHistory) await syncSourceWebdavHistory();
    if (s.webDavEnableCollect)
      await syncSourceWebdavCollect(!!options.uploadOnly);
    if (sourceShieldSyncEnabled()) await syncSourceWebdavShield();
  })();
}
export function sourceShieldSyncEnabled() {
  const s = useSettingsStore.getState().settings;
  return s.webDavEnable && s.webDavEnableDanmakuShield;
}
/** Source deliberately queues EVERY shield request, including an edit during
 * upload. Coalescing would drop that second pass and lose propagation. */
export async function syncSourceWebdavShield() {
  if (!sourceShieldSyncEnabled()) return;
  const device = await getSourceShieldDeviceId();
  return runExclusive(() => performSourceShieldSync(device));
}
async function performSourceShieldSync(device: string) {
  if (!sourceShieldSyncEnabled()) return;
  if (!webdavInitialized()) await initialize();
  const server = config(),
    dav = sourceDavClient((path, method, body, headers) => {
      if (!sameServer(server, config()))
        throw Error('服务器配置已改变，同步已取消');
      return request(path, method, body, headers, server);
    }, server.url);
  const dir = '/kazumiSync/danmakuShield';
  await dav.ensureDirectory(dir);
  let remote: SourceShieldState = new Map();
  for (const entry of await dav.list(dir)) {
    if (entry.isDir || !isSourceShieldDeviceFile(entry.name)) continue;
    remote = mergeSourceShield(
      remote.values(),
      decodeSourceShield(await dav.read(`${dir}/${entry.name}`)).values(),
    );
  }
  if (!sourceShieldSyncEnabled()) return;
  const merged = await mergeSourceShieldState(remote);
  await dav.publish(`${dir}/${device}.json`, encodeSourceShield(merged));
}

/** Source collection sync queues every invocation. Files are ordinary Hive CE
 * backups under /kazumiSync, independent of the history event protocol. */
export function syncSourceWebdavCollect(uploadOnly = false): Promise<void> {
  return runExclusive(() => performSourceCollectSync(uploadOnly));
}
async function performSourceCollectSync(uploadOnly: boolean) {
  if (!webdavInitialized()) await initialize();
  const server = config();
  const same = () => {
    if (!sameServer(server, config()))
      throw Error('服务器配置已改变，同步已取消');
  };
  const dav = sourceDavClient((path, method, body, headers) => {
    same();
    return request(path, method, body, headers, server);
  }, server.url);
  const root = '/kazumiSync';
  const upload = async () => {
    const state = useCollectStore.getState();
    state.ensureSourceChanges();
    await dav.publish(
      root + '/collectibles.tmp',
      encodeSourceCollectFile(useCollectStore.getState().items),
    );
    const changes = useCollectStore.getState().ensureSourceChanges();
    if (changes.length)
      await dav.publish(
        root + '/collectchanges.tmp',
        encodeSourceCollectChangesFile(changes),
      );
  };
  if (uploadOnly) {
    await upload();
    return;
  }
  const files = await dav.list(root),
    hasCollect = files.some(f => f.name === 'collectibles.tmp'),
    hasChanges = files.some(f => f.name === 'collectchanges.tmp');
  if (!hasCollect && !hasChanges) {
    await upload();
    return;
  }
  // Dart Future.wait defaults to eagerError:false. Keep the exclusive slot
  // until both transfers settle, even when one fails, before starting a retry.
  const readErrors: unknown[] = [];
  const read = async (path: string) => {
    try {
      return await dav.readBytes(path);
    } catch (error) {
      readErrors.push(error);
      return null;
    }
  };
  const [collectBytes, changeBytes] = await Promise.all([
    hasCollect ? read(root + '/collectibles.tmp') : null,
    hasChanges ? read(root + '/collectchanges.tmp') : null,
  ]);
  if (readErrors.length) throw readErrors[0];
  const remote = collectBytes ? decodeSourceCollectFile(collectBytes) : [],
    remoteChanges = changeBytes
      ? decodeSourceCollectChangesFile(changeBytes)
      : [];
  same();
  if (remote.length || remoteChanges.length) {
    const state = useCollectStore.getState(),
      changes = state.ensureSourceChanges();
    const merged = mergeSourceWebdavCollect(
      state.items,
      changes,
      remote,
      remoteChanges,
    );
    state.restoreSourceCollect(merged.items, merged.changes);
  }
  await upload();
}
