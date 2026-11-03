import cases from '../test-support/source-sync-settings/results.json';
import {
  sourceWebdavUrl,
  sourceWebdavHost,
  webdavSettingsStatus,
} from '@/utils/source-sync-settings';
test('matches actual Source form acceptance and Dart server-host labels', () => {
  for (const row of cases) {
    expect({
      value: row.value,
      valid: sourceWebdavUrl(row.value) !== null,
    }).toEqual({ value: row.value, valid: row.error === null });
    if (row.error === null)
      expect({ value: row.value, host: sourceWebdavHost(row.value) }).toEqual({
        value: row.value,
        host: row.host,
      });
  }
});
test('configured master with no selected content has its own card status', () => {
  expect(webdavSettingsStatus('\u0085 ', true, true)).toBe('unconfigured');
  expect(webdavSettingsStatus('https://dav.example', false, true)).toBe(
    'disabled',
  );
  expect(webdavSettingsStatus('https://dav.example', true, false)).toBe(
    'contentRequired',
  );
  expect(webdavSettingsStatus('https://dav.example', true, true)).toBe(
    'enabled',
  );
});
