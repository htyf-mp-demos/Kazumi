import { createMMKV } from 'react-native-mmkv';
import type { StateStorage } from 'zustand/middleware';

/** Kazumi 独立命名空间；所有业务 key 归此实例，避免与宿主及其他小程序混用。 */
export const storage = createMMKV({
  id: 'kazumi.htyfappfdee60c7512d0b292a63f252e8e64f16.v1',
});

/** Zustand 同步持久化适配器。删除与空字符串有不同语义。 */
export const appStorage: StateStorage = {
  getItem: key => storage.getString(key) ?? null,
  setItem: (key, value) => storage.set(key, value),
  removeItem: key => storage.remove(key),
};
