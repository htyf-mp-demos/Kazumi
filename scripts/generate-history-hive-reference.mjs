import fs from 'node:fs';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
const dir='test-support/source-history-hive',work='.htyf/history-hive-reference';
fs.mkdirSync(dir,{recursive:true});fs.mkdirSync(work,{recursive:true});
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const inherited=JSON.parse(fs.readFileSync('test-support/source-hive-collect/provenance.json','utf8'));
for(const name of Object.keys(inherited.copies))if(name!=='probe.dart')fs.copyFileSync('test-support/source-hive-collect/'+name,dir+'/'+name);
const extra={
 'history_module.dart':'../../../github/Kazumi/lib/modules/history/history_module.dart',
 'history_module.g.dart':'../../../github/Kazumi/lib/modules/history/history_module.g.dart',
 'history_sync.dart':'../../../github/Kazumi/lib/modules/history/history_sync.dart',
};
for(const[name,path]of Object.entries(extra))fs.writeFileSync(dir+'/'+name,`part of 'probe.dart';\n`+fs.readFileSync(path,'utf8').replace(/^import [^\n]+\n/gm,'').replace(/^part [^\n]+\n/gm,'').replace(/^[ \t]*@Hive(?:Type|Field)\([^\n]+\)\n/gm,''));
let adapters=fs.readFileSync(dir+'/adapters.dart','utf8');
const tag=fs.readFileSync('../../../github/Kazumi/lib/modules/bangumi/bangumi_tag.dart','utf8').slice(fs.readFileSync('../../../github/Kazumi/lib/modules/bangumi/bangumi_tag.dart','utf8').indexOf('class BangumiTag')).replace(/^[ \t]*@HiveField\([^\n]+\)\n/gm,'');
adapters=adapters.slice(0,adapters.indexOf('class BangumiTag'))+tag+'\n'+adapters.slice(adapters.indexOf('class BangumiItem'));
fs.writeFileSync(dir+'/adapters.dart',adapters);
let probe=fs.readFileSync('test-support/source-hive-collect/probe.dart','utf8');
probe=probe.replace("part 'adapters.dart';",`part 'adapters.dart';\n${Object.keys(extra).map(p=>`part '${p}';`).join('\n')}`);
probe=probe.replace('dynamic normalized(dynamic v){','dynamic normalized(dynamic v){if(v is History)return {\'kind\':\'history\',\'value\':HistorySyncCodec.historyToJson(v)};');
probe=probe.replace('}else{writer.write(parse(value));}}',`}else if(value is Map&&value['kind']=='map'){writer.writeTypeId(11);writer.writeUint32((value['entries']as List).length);for(final entry in value['entries']){rawWrite(writer,entry[0]);rawWrite(writer,entry[1]);}}else{writer.write(parse(value));}}`);
probe=probe.replace('..registerAdapter(BangumiItemAdapter())','..registerAdapter(HistoryAdapter())..registerAdapter(ProgressAdapter())..registerAdapter(BangumiItemAdapter())');
fs.writeFileSync(dir+'/probe.dart',probe);
const int=n=>({kind:'int',value:String(n)}), map=entries=>({kind:'map',entries}), raw=(type,fields)=>({kind:'raw',type,fields});
const bangumi=raw(32,[[0,int(7)],[1,int(2)],[2,'Source原版🌸'],[3,'中文'],[4,'简介'],[5,'2026-10-28'],[6,int(3)],[7,int(1)],[8,map([['large','https://example.test/image']])]]);
const history=(version=9,pversion=4,kind='online',utc=false)=>{
 const fields=[[0,map([[int(2),raw(34,[[0,int(2)],[1,int(1)],[2,int(1234)],...(pversion>=4?[[3,int(100)]]:[])])]])],[1,int(2)],[2,'原版源'],[3,bangumi],[4,{kind:'date',millis:100,utc}],[5,'https://example.test/subject']];
 if(version>=7)fields.push([6,'第2集']);if(version>=8)fields.push([7,kind]);if(version>=9)fields.push([8,'https://example.test/episode/2']);return raw(33,fields);
};
const cases=[];
for(const version of[6,7,8,9])for(const pversion of[3,4])for(const kind of['online','offline','unknown'])cases.push({frames:[{key:'原版源7',value:history(version,pversion,kind)}]});
for(const utc of[false,true])cases.push({frames:[{key:'z',value:history(9,4,'online',utc)},{key:'a',value:history(9,4,'offline',utc)},{key:'z',deleted:true}]});
cases.push({frames:[]});
const invalid=history();invalid.fields[0]=[0,map([['2',raw(34,[[0,int(2)],[1,int(0)],[2,int(1)]])]])];cases.push({frames:[{key:'invalid',value:invalid}]});
const config=work+'/packages.json';fs.writeFileSync(config,JSON.stringify({configVersion:2,packages:[]}));
const sdk='.htyf/tools/dart-3.13.7/dart-sdk/bin/dart';
function run(){fs.writeFileSync(dir+'/cases.json',JSON.stringify(cases));const p=spawnSync(sdk,[`--packages=${config}`,dir+'/probe.dart',dir+'/cases.json'],{encoding:'utf8',env:{...process.env,TZ:'Asia/Shanghai'},maxBuffer:15e6});if(p.status!==0)throw Error(p.stderr);return JSON.parse(p.stdout);}
let results=run();const valid=Buffer.from(results[0].encoded,'base64');for(const size of[1,4,valid.length-1])cases.push({bytes:valid.subarray(0,size).toString('base64')});const bad=Buffer.from(valid);bad[bad.length-1]^=1;cases.push({bytes:bad.toString('base64')});results=run();fs.writeFileSync(dir+'/results.json',JSON.stringify(results,null,2)+'\n');
const sourceFiles={...inherited.sourceFiles,...Object.fromEntries(Object.values(extra).map(p=>[p,sha(fs.readFileSync(p))])), '../../../github/Kazumi/lib/modules/bangumi/bangumi_tag.dart':sha(fs.readFileSync('../../../github/Kazumi/lib/modules/bangumi/bangumi_tag.dart'))};
fs.writeFileSync(dir+'/provenance.json',JSON.stringify({generatedAt:new Date().toISOString(),cases:cases.length,sourceFiles,copies:Object.fromEntries(fs.readdirSync(dir).filter(p=>p.endsWith('.dart')).map(p=>[p,sha(fs.readFileSync(dir+'/'+p))])),scope:'Complete installed Hive reader/writer/frame/CRC/registry plus Source generated History/Progress/Bangumi/Tag adapters and complete Source history codec. Imports/Hive annotations rewritten only; explicit DTO/logger/in-memory keystore adapters inherited from Hive111. Not native Hive filesystem execution.'},null,2)+'\n');console.log(JSON.stringify({cases:cases.length,valid:results.filter(r=>r.ok).length}));
