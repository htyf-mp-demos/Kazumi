import cases from '../test-support/source-shield/cases.json';
import expected from '../test-support/source-shield/results.json';
import {
  decodeSourceShield,
  encodeSourceShield,
  mergeSourceShield,
  sourceShieldRules,
  sourceShieldLatestTimestamp,
} from '@/utils/source-shield';
import {
  initializeSourceShield,
  mergeSourceShieldState,
  onSourceShieldChange,
  setSourceShieldRule,
} from '@/services/source-shield-repository';
import { replaceSourceDavFile } from '@/services/source-webdav-client';
import { useSettingsStore } from '@/stores/settings-store';
import { storage } from '@/services/storage';
type Row = {
  kind: string;
  documents?: string[];
  rules?: string[];
  saved?: string;
  operations?: {
    op: string;
    rule?: string;
    deleted?: boolean;
    document?: string;
    clock?: number;
  }[];
  temporary?: boolean;
  destination?: boolean;
  faults?: Record<string, number[]>;
};
afterEach(() => {
  jest.restoreAllMocks();
  useSettingsStore.getState().reset();
  storage.remove('kazumi-shield-changes');
});
test('160 actual Source codec/merge scenarios retain int64, Dart int-vs-double, device ties, tombstones, UTF16 limits/order and exact bytes', () => {
  for (let i = 0; i < cases.length; i++) {
    const row = cases[i] as Row;
    if (row.kind !== 'codec') continue;
    let actual: unknown;
    try {
      let state = new Map();
      for (const raw of row.documents!)
        state = mergeSourceShield(
          state.values(),
          decodeSourceShield(raw).values(),
        );
      actual = {
        ok: true,
        encoded: encodeSourceShield(state),
        rules: sourceShieldRules(state),
        latest: String(sourceShieldLatestTimestamp(state)),
      };
    } catch {
      actual = { ok: false };
    }
    expect({ i, ...(actual as object) }).toEqual({ i, ...expected[i] });
  }
});
test('54 complete actual Source repository scenarios match projection ordering, no-op restores, corruption preservation, timestamps and change events', async () => {
  let clock = 1000;
  jest.spyOn(Date, 'now').mockImplementation(() => clock);
  for (let i = 0; i < cases.length; i++) {
    const row = cases[i] as Row;
    if (row.kind !== 'repository') continue;
    useSettingsStore.getState().reset();
    storage.remove('kazumi-shield-changes');
    useSettingsStore.setState({
      settings: {
        ...useSettingsStore.getState().settings,
        danmakuShieldSyncDeviceId: 'local',
        danmakuShieldSyncState: row.saved!,
        danmakuShield: [...row.rules!],
      },
    });
    const events: string[] = [],
      steps: unknown[] = [];
    const off = onSourceShieldChange(change => events.push(change));
    try {
      for (const op of row.operations!) {
        clock = op.clock ?? 1000;
        let ok = true,
          changed: boolean | null = null;
        try {
          switch (op.op) {
            case 'initialize':
              await initializeSourceShield();
              break;
            case 'set':
              changed = await setSourceShieldRule(op.rule!, op.deleted!);
              break;
            case 'merge':
              await mergeSourceShieldState(decodeSourceShield(op.document!));
              break;
          }
        } catch {
          ok = false;
        }
        const s = useSettingsStore.getState().settings;
        steps.push({
          ok,
          changed,
          rules: s.danmakuShield,
          saved: s.danmakuShieldSyncState,
          corrupt: s.danmakuShieldSyncCorruptState,
          events: [...events],
        });
      }
    } finally {
      off();
    }
    expect({ i, steps }).toEqual({ i, ...expected[i] });
  }
});
test('40 complete Source remote-committer fault traces preserve cleanup and replacement behavior', async () => {
  for (let i = 0; i < cases.length; i++) {
    const row = cases[i] as Row;
    if (row.kind !== 'commit') continue;
    const files: Record<string, string> = {
        ...(row.temporary ? { tmp: 'old-temp' } : {}),
        ...(row.destination ? { dest: 'old-dest' } : {}),
      },
      trace: string[] = [],
      counts: Record<string, number> = {};
    const call = (key: string) => {
      trace.push(key);
      counts[key] = (counts[key] ?? 0) + 1;
      if (row.faults?.[key]?.includes(counts[key])) throw Error('fault');
    };
    let ok = true;
    try {
      await replaceSourceDavFile('tmp', 'dest', {
        remove: async p => {
          call('remove-' + p);
          delete files[p];
        },
        upload: async p => {
          files[p] = 'partial';
          call('upload');
          files[p] = 'new';
        },
        rename: async (a, b) => {
          call('rename');
          files[b] = files[a];
          delete files[a];
        },
        exists: async p => {
          call('exists-' + p);
          return p in files;
        },
      });
    } catch {
      ok = false;
    }
    expect({ i, ok, trace, files }).toEqual({ i, ...expected[i] });
  }
});
