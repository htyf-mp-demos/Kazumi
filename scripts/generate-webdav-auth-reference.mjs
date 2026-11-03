import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
const dir = 'test-support/source-webdav-auth',
  work = '.htyf/auth109-reference';
fs.mkdirSync(dir, { recursive: true });
fs.mkdirSync(work, { recursive: true });
const auth = '.htyf/vendor-reference/webdav108/auth.dart',
  md5 = '.htyf/vendor-reference/webdav109/md5.dart',
  utils = '.htyf/vendor-reference/webdav107/utils.dart',
  dio = '.htyf/vendor-reference/webdav107/webdav_dio.dart';
fs.writeFileSync(
  dir + '/source-auth.dart',
  fs
    .readFileSync(auth, 'utf8')
    .replace("'utils.dart'", "'source-helpers.dart'"),
);
fs.copyFileSync(md5, dir + '/source-md5.dart');
const helperSource = fs.readFileSync(utils, 'utf8'),
  fn = prefix => {
    const start = helperSource.indexOf(prefix);
    return helperSource.slice(start, helperSource.indexOf('\n}', start) + 2);
  };
fs.writeFileSync(
  dir + '/source-helpers.dart',
  "import 'dart:convert';import 'source-md5.dart';\n" +
    fn('String md5Hash') +
    '\n' +
    fn('String trim') +
    '\n' +
    fn('String ltrim') +
    '\n' +
    fn('String rtrim') +
    '\n' +
    fn('String join') +
    "\nList<String> nonces=['0123456789abcdef'];int nonceIndex=0;String computeNonce()=>nonces[(nonceIndex++)%nonces.length];\nStateError newResponseError(dynamic response)=>StateError('response failure');\n",
);
const source = fs.readFileSync(dio, 'utf8'),
  start = source.indexOf('  Future<Response<T>> req<T>('),
  end = source.indexOf('\n  // OPTIONS', start),
  method = source.slice(start, end);
if (
  !method.includes('stale=true') ||
  !method.includes('resp.statusCode == 302')
)
  throw Error('Complete req method missing');
fs.writeFileSync(
  dir + '/source-request.dart',
  "import 'source-auth.dart';import 'source-helpers.dart';import 'adapters.dart';\nclass SourceRequestAdapter extends RequestAdapter {SourceRequestAdapter(super.script);\n" +
    method +
    '\n}\n',
);
fs.writeFileSync(
  dir + '/adapters.dart',
  `import 'source-auth.dart';
typedef ProgressCallback=void Function(int,int);class CancelToken{}
class Options {Options({this.method});String?method;Map<String,dynamic>?headers;}
class Client {Client(this.uri,this.auth);String uri;Auth auth;}
class ResponseHeaders {ResponseHeaders(Map<String,dynamic>values):map={for(final e in values.entries)e.key.toLowerCase():e.value is List?List<String>.from(e.value):[e.value.toString()]};final Map<String,List<String>>map;String?value(String key){final values=map[key.toLowerCase()];if(values==null)return null;if(values.length!=1)throw StateError('Multiple header values');return values.single;}}
class Response<T>{Response(this.statusCode,this.headers);final int statusCode;final ResponseHeaders headers;}
class RequestAdapter {RequestAdapter(this.script);final List<dynamic>script;final List<Map<String,dynamic>>trace=[];int index=0;Future<Response<T>>requestUri<T>(Uri uri,{required Options options,dynamic data,ProgressCallback?onSendProgress,ProgressCallback?onReceiveProgress,CancelToken?cancelToken})async{trace.add({'url':uri.toString(),'method':options.method,'body':data,'headers':{'accept-charset':'utf-8','content-type':'application/octet-stream',for(final e in options.headers!.entries)e.key.toLowerCase():e.value}});if(index>=script.length)throw StateError('Script exhausted');final row=script[index++]as Map<String,dynamic>;return Response<T>(row['status'],ResponseHeaders(Map<String,dynamic>.from(row['headers']??{})));}}
`,
);
fs.writeFileSync(
  dir + '/probe.dart',
  `import 'dart:convert';import 'dart:io';import 'source-auth.dart';import 'source-helpers.dart' as helper;import 'source-request.dart';import 'adapters.dart';
Map snapshot(Auth auth)=>{'mode':auth.type.name,if(auth is DigestAuth)'parts':auth.dParts.parts};
Future<Map<String,dynamic>>run(Map<String,dynamic>row)async{
 helper.nonces=List<String>.from(row['nonces']??['0123456789abcdef']);helper.nonceIndex=0;
 if(row['kind']=='parts')return {'parts':DigestParts(row['header']).parts};
 Auth auth=Auth(user:row['user']??'user',pwd:row['password']??'pass');if(row['mode']=='basic')auth=BasicAuth(user:auth.user,pwd:auth.pwd);if(row['mode']=='digest')auth=DigestAuth(user:auth.user,pwd:auth.pwd,dParts:DigestParts(row['header']));
 if(row['kind']=='authorize'){try{return {'ok':true,'authorization':auth.authorize(row['method'],row['path']),...snapshot(auth),'nonceCalls':helper.nonceIndex};}catch(_){return {'ok':false,...snapshot(auth),'nonceCalls':helper.nonceIndex};}}
 final client=Client(row['base'],auth),request=SourceRequestAdapter(List<dynamic>.from(row['responses']));
 try{final response=await request.req<dynamic>(client,row['method'],row['path'],data:row['body'],optionsHandler:(o)=>o.headers!.addAll(Map<String,dynamic>.from(row['extra']??{})));return {'ok':true,'status':response.statusCode,'trace':request.trace,...snapshot(client.auth),'nonceCalls':helper.nonceIndex};}catch(_){return {'ok':false,'trace':request.trace,...snapshot(client.auth),'nonceCalls':helper.nonceIndex};}
}
void main(List<String>args)async{final rows=jsonDecode(File(args.single).readAsStringSync())as List,results=[];for(final row in rows){results.add(await run(Map<String,dynamic>.from(row)));}stdout.write(jsonEncode(results));}
`,
);
const cases = [],
  headers = [
    null,
    '',
    'Basic realm="webdav"',
    'Digest nonce="n", realm="r", qop="auth", opaque="op", algorithm=MD5',
    'Digest realm="r", nonce="n"',
    'Digest realm="r", nonce="n", qop="auth-int", entityBody="payload"',
    'Digest realm="r", nonce="n", qop="auth-int"',
    'Digest realm="r", nonce="n", qop="auth", algorithm=MD5-sess',
    'Digest realm="r", nonce="n", qop="auth", algorithm=SHA-256',
    'Digest realm="r", nonce="n", qop="auth,auth-int"',
    'Digest realm="nonce", nonce="n", qop="auth"',
    'Digest NONCE="N", Realm="R", QOP="auth", Algorithm=MD5',
    'Digest nonce',
    'Digest nonce=',
    'Digest nonce="old", nonce="new", qop=""',
    'Digest nonce="n", qop="auth"\n',
    'Digest nonce="n", qop= "auth"',
    'Digest nonce="n", realm="a,b", qop="auth"',
  ];
for (const header of headers) cases.push({ kind: 'parts', header });
const credentials = [
    ['user', 'pass'],
    ['用户', '密码'],
    ['u\ud800', 'p\udfff'],
    ['a"b', 'x\ny'],
  ],
  paths = [
    '/',
    '/kazumiSync/danmakuShield/a.json.cache',
    '/路径 a/[]?x=%20&y=#片段',
    '/\ud800',
  ];
for (const mode of ['none', 'basic', 'digest'])
  for (const [user, password] of credentials)
    for (const path of paths)
      for (const method of ['OPTIONS', 'PUT', 'MOVE'])
        for (const header of mode === 'digest' ? headers.slice(3, 12) : [null])
          cases.push({
            kind: 'authorize',
            mode,
            user,
            password,
            path,
            method,
            header,
          });
const add = (responses, extra = {}) =>
  cases.push({
    kind: 'request',
    base: 'https://dav.test/base/',
    path: '/kazumiSync/item.json',
    method: 'PUT',
    body: '{"test":1}',
    user: 'u',
    password: 'p',
    responses,
    ...extra,
  });
add([{ status: 200 }]);
add([
  { status: 401, headers: { 'www-authenticate': 'Basic realm="r"' } },
  { status: 200 },
]);
add([
  { status: 401, headers: { 'www-authenticate': 'BASIC realm="r"' } },
  { status: 401, headers: { 'www-authenticate': 'Basic realm="r"' } },
]);
add([{ status: 401 }]);
add([{ status: 401, headers: { 'www-authenticate': 'Bearer realm="r"' } }]);
for (const header of headers.slice(3, 12)) {
  add([
    { status: 401, headers: { 'www-authenticate': header } },
    { status: 200 },
  ]);
  add(
    [
      { status: 401, headers: { 'www-authenticate': header } },
      {
        status: 401,
        headers: {
          'www-authenticate':
            'Digest realm="r", nonce="new", qop="auth", stale=true',
        },
      },
      { status: 200 },
    ],
    { nonces: ['first', 'second'] },
  );
}
add([
  {
    status: 401,
    headers: { 'www-authenticate': 'Digest realm="r",nonce="n",qop="auth"' },
  },
  {
    status: 401,
    headers: {
      'www-authenticate':
        'Digest realm="r",nonce="new",qop="auth",stale="true"',
    },
  },
]);
for (const location of ['/moved', 'relative', 'https://dav.test/absolute', ''])
  add([{ status: 302, headers: { location } }, { status: 200 }], {
    extra: { Depth: '1', 'Content-Type': 'application/xml' },
  });
for (const status of [301, 303, 307, 308, 404, 500])
  add([{ status, headers: { location: '/elsewhere' } }]);
add([{ status: 302 }]);
add([
  { status: 401, headers: { 'www-authenticate': 'Basic realm="r"' } },
  { status: 302, headers: { location: '/moved' } },
  { status: 200 },
]);
add(
  [
    {
      status: 401,
      headers: { 'www-authenticate': 'Digest realm="r",nonce="n",qop="auth"' },
    },
    { status: 302, headers: { location: '/moved' } },
    { status: 200 },
  ],
  { nonces: ['first', 'second'] },
);
add([
  ...Array.from({ length: 24 }, (_, i) => ({
    status: 302,
    headers: { location: '/hop' + i },
  })),
  { status: 200 },
]);
fs.writeFileSync(dir + '/cases.json', JSON.stringify(cases, null, 2) + '\n');
fs.writeFileSync(
  work + '/packages.json',
  JSON.stringify({ configVersion: 2, packages: [] }),
);
const dart = path.resolve('.htyf/tools/dart-3.13.7/dart-sdk/bin/dart'),
  run = args => {
    const r = spawnSync(dart, args, {
      encoding: 'utf8',
      env: {
        ...process.env,
        PUB_CACHE: path.resolve(work + '/pub-cache'),
        DART_SUPPRESS_ANALYTICS: 'true',
      },
      maxBuffer: 10e6,
    });
    if (r.status !== 0) throw Error(r.stderr || r.error?.message);
    return r.stdout + r.stderr;
  };
const sdk = run(['--version']).trim();
if (!sdk.includes('Dart SDK version: 3.13.7 ')) throw Error(sdk);
fs.writeFileSync(
  dir + '/results.json',
  JSON.stringify(
    JSON.parse(
      run([
        `--packages=${path.resolve(work + '/packages.json')}`,
        path.resolve(dir + '/probe.dart'),
        path.resolve(dir + '/cases.json'),
      ]),
    ),
    null,
    2,
  ) + '\n',
);
const sha = p =>
  crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
fs.writeFileSync(
  dir + '/provenance.json',
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      sdk,
      cases: cases.length,
      counts: Object.fromEntries(
        ['parts', 'authorize', 'request'].map(k => [
          k,
          cases.filter(x => x.kind === k).length,
        ]),
      ),
      sourceFiles: Object.fromEntries(
        [auth, md5, utils, dio].map(p => [p, sha(p)]),
      ),
      copies: Object.fromEntries(
        [
          'source-auth.dart',
          'source-md5.dart',
          'source-helpers.dart',
          'source-request.dart',
          'adapters.dart',
          'probe.dart',
        ].map(p => [p, sha(dir + '/' + p)]),
      ),
      scope:
        'Complete installed Auth/DigestParts/MD5 and WdDio.req bodies with unchanged helper bodies. Explicit fixed-nonce, request/response/options/header/default-content-type and error-class adapters; actual Dart UTF8/Base64/Uri. No native randomness, Expo MD5, Dio sockets/streams/timeout engine, Flutter widget or server execution.',
    },
    null,
    2,
  ) + '\n',
);
console.log(
  JSON.stringify({
    cases: cases.length,
    counts: Object.fromEntries(
      ['parts', 'authorize', 'request'].map(k => [
        k,
        cases.filter(x => x.kind === k).length,
      ]),
    ),
  }),
);
