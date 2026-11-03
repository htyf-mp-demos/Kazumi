import * as picker from '@/services/document-picker';
import { importDrpyRuleFile } from '@/services/source-script-import';
import { sourcePluginController } from '@/stores/plugin-catalog-store';

afterEach(() => jest.restoreAllMocks());

it('selects a named JavaScript file and commits the exact source through the rule controller', async () => {
  jest.spyOn(picker, 'pickNamedTextDocument').mockResolvedValue({ name:'来源.js', text:'export default {}\n' });
  const save = jest.spyOn(sourcePluginController, 'updatePlugins').mockResolvedValue();
  const result = await importDrpyRuleFile();
  expect(picker.pickNamedTextDocument).toHaveBeenCalledWith('script-rule');
  expect(result).toMatchObject({ name:'来源', scriptSource:{ format:'drpy3', code:'export default {}\n' } });
  expect(save).toHaveBeenCalledWith([result]);
});

it('does not write after cancellation, an invalid file, or a failed save', async () => {
  const pick = jest.spyOn(picker, 'pickNamedTextDocument')
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce({ name:'invalid.json', text:'{}' })
    .mockResolvedValueOnce({ name:'valid.js', text:'export default {}' });
  const save = jest.spyOn(sourcePluginController, 'updatePlugins').mockRejectedValue(Error('disk'));
  await expect(importDrpyRuleFile()).resolves.toBeNull();
  await expect(importDrpyRuleFile()).rejects.toThrow(/JavaScript/);
  expect(save).not.toHaveBeenCalled();
  await expect(importDrpyRuleFile()).rejects.toThrow('disk');
  expect(pick).toHaveBeenCalledTimes(3);
  expect(save).toHaveBeenCalledTimes(1);
});
