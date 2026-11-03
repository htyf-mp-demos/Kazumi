import * as FS from '@dr.pogodin/react-native-fs';
import { Platform, TurboModuleRegistry, type TurboModule } from 'react-native';
import {
  documentFilePath,
  pickTextDocument,
  pickNamedTextDocument,
  pickRuleDocument,
  pickScriptDirectory,
  textDocumentTypes,
} from '@/services/document-picker';
jest.mock('@dr.pogodin/react-native-fs', () => ({ readFile: jest.fn(), readDir:jest.fn(), stat:jest.fn() }));
beforeEach(() => jest.clearAllMocks());
afterEach(() => jest.restoreAllMocks());

it('snapshots the selected iOS directory and always releases temporary access', async () => {
  const picker = {pickDirectory:jest.fn(async () => ({uri:'file:///tmp/chosen'})), releaseSecureAccess:jest.fn(async () => {})};
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(picker as unknown as TurboModule);
  jest.mocked(FS.readDir).mockResolvedValue([{name:'main.js',path:'/tmp/chosen/main.js'}] as never);
  jest.mocked(FS.stat).mockResolvedValue({size:2,isFile:() => true,isDirectory:() => false} as never);
  jest.mocked(FS.readFile).mockResolvedValue('e30=');
  await expect(pickScriptDirectory()).resolves.toEqual({entries:['main.js'],files:[{path:'main.js',base64:'e30='}]});
  expect(picker.releaseSecureAccess).toHaveBeenCalledWith(['file:///tmp/chosen']);
  jest.mocked(FS.stat).mockResolvedValue({size:0,isFile:() => false,isDirectory:() => false} as never);
  await expect(pickScriptDirectory()).rejects.toThrow(/不支持/);
  expect(picker.releaseSecureAccess).toHaveBeenCalledTimes(2);
});
it('reads Android root files and reports nested trees the shared file module cannot enumerate', async () => {
  jest.replaceProperty(Platform, 'OS', 'android');
  const picker = {pickDirectory:jest.fn(async () => ({uri:'content://provider/tree/root'}))};
  const fs = {statDir:jest.fn(async () => [{filename:'main.js',path:'content://provider/tree/root/document/main',size:2,type:'file'}]),readFile:jest.fn(async () => 'e30=')};
  jest.spyOn(TurboModuleRegistry, 'get').mockImplementation(name => (name === 'RNDocumentPicker' ? picker : fs) as unknown as TurboModule);
  await expect(pickScriptDirectory()).resolves.toEqual({entries:['main.js'],files:[{path:'main.js',base64:'e30='}]});
  fs.statDir.mockResolvedValueOnce([{filename:'sub',path:'content://provider/tree/root/document/sub',size:0,type:'directory'}]);
  await expect(pickScriptDirectory()).rejects.toThrow(/嵌套/);
});

it('imports a rule using the existing document picker native module without the host SDK', async () => {
  const pick = jest.fn(async () => [{ uri: 'file:///tmp/source%20rule.json' }]);
  jest
    .spyOn(TurboModuleRegistry, 'get')
    .mockReturnValue({ pick } as unknown as TurboModule);
  jest.mocked(FS.readFile).mockResolvedValueOnce('{"name":"source"}');
  expect(await pickTextDocument('rule')).toBe('{"name":"source"}');
  expect(pick).toHaveBeenCalledWith({
    mode: 'import',
    allowMultiSelection: false,
    allowVirtualFiles: false,
    type: ['public.json'],
  });
});
it('selects a JavaScript source with its original name and leaves JSON picker types unchanged', async () => {
  const pick = jest.fn(async () => [{ uri:'file:///tmp/import.js', name:'央视频-dr3.js' }]);
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue({ pick } as unknown as TurboModule);
  jest.mocked(FS.readFile).mockResolvedValueOnce('export default {}');
  await expect(pickNamedTextDocument('script-rule')).resolves.toEqual({ name:'央视频-dr3.js', text:'export default {}' });
  expect(textDocumentTypes('script-rule', 'ios')).toEqual(['com.netscape.javascript-source']);
  expect(textDocumentTypes('script-rule', 'android')).toEqual(['application/javascript', 'text/javascript', 'text/plain']);
  expect(textDocumentTypes('rule', 'ios')).toEqual(['public.json']);
});
it('allows JSON and JavaScript through the ordinary rule file picker, including nameless JSON providers', async () => {
  const pick = jest.fn(async () => [{ uri:'content://provider/document/123' }]);
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue({ pick } as unknown as TurboModule);
  jest.mocked(FS.readFile).mockResolvedValueOnce('{"name":"JSON"}');
  await expect(pickRuleDocument()).resolves.toEqual({ name:undefined, text:'{"name":"JSON"}' });
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({
    type:['public.json', 'com.netscape.javascript-source'],
  }));
});

it('uses a local file URL as a fallback name and refuses to guess names from content URIs', async () => {
  const pick = jest.fn().mockResolvedValueOnce([{ uri:'file:///tmp/%E5%A4%AE%E8%A7%86.js' }])
    .mockResolvedValueOnce([{ uri:'content://provider/document/123' }]);
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue({ pick } as unknown as TurboModule);
  jest.mocked(FS.readFile).mockResolvedValueOnce('export default {}');
  await expect(pickNamedTextDocument('script-rule')).resolves.toEqual({ name:'央视.js', text:'export default {}' });
  await expect(pickNamedTextDocument('script-rule')).rejects.toThrow(/文件名/);
  expect(FS.readFile).toHaveBeenCalledTimes(1);
});
it('uses actual picker platform identifiers for rule and comment documents', () => {
  expect(textDocumentTypes('rule', 'ios')).toEqual(['public.json']);
  expect(textDocumentTypes('rule', 'android')).toEqual(['application/json']);
  expect(textDocumentTypes('danmaku', 'ios')).toEqual([
    'public.json',
    'public.xml',
    'public.plain-text',
  ]);
  expect(textDocumentTypes('danmaku', 'android')).toContain('application/xml');
});
it('decodes local document URLs once and preserves Android content provider URIs', () => {
  expect(documentFilePath('file:///tmp/%E8%A7%84%E5%88%99%20%2520.json')).toBe(
    '/tmp/规则 %20.json',
  );
  expect(documentFilePath('file://localhost/tmp/file.json')).toBe(
    '/tmp/file.json',
  );
  expect(documentFilePath('content://documents/tree/file%20name')).toBe(
    'content://documents/tree/file%20name',
  );
  expect(documentFilePath('file:///tmp/bad%.json')).toBe('/tmp/bad%.json');
});
it('reads the selected document as UTF-8 and treats an empty result as cancellation', async () => {
  const pick = jest
    .fn()
    .mockResolvedValueOnce([
      { uri: 'file:///tmp/test%20rule.json', name: 'test rule.json' },
    ])
    .mockResolvedValueOnce([]);
  jest
    .spyOn(TurboModuleRegistry, 'get')
    .mockReturnValue({ pick } as unknown as TurboModule);
  jest.mocked(FS.readFile).mockResolvedValueOnce('{"name":"local"}');
  expect(await pickTextDocument('rule')).toBe('{"name":"local"}');
  expect(FS.readFile).toHaveBeenCalledWith('/tmp/test rule.json', 'utf8');
  expect(await pickTextDocument('rule')).toBeNull();
  expect(FS.readFile).toHaveBeenCalledTimes(1);
});

it('treats native picker cancellation as cancellation and propagates other failures', async () => {
  const failure = Error('picker unavailable');
  const pick = jest
    .fn()
    .mockRejectedValueOnce({ code: 'OPERATION_CANCELED' })
    .mockRejectedValueOnce(failure);
  jest
    .spyOn(TurboModuleRegistry, 'get')
    .mockReturnValue({ pick } as unknown as TurboModule);
  await expect(pickTextDocument('rule')).resolves.toBeNull();
  await expect(pickTextDocument('rule')).rejects.toBe(failure);
  expect(FS.readFile).not.toHaveBeenCalled();
});

it('reports a missing native picker without silently pretending the user cancelled', async () => {
  jest.spyOn(TurboModuleRegistry, 'get').mockReturnValue(null);
  await expect(pickTextDocument('rule')).rejects.toThrow(
    '当前环境不支持文件选择',
  );
});
