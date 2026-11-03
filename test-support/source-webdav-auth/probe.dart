import 'dart:convert';import 'dart:io';import 'source-auth.dart';import 'source-helpers.dart' as helper;import 'source-request.dart';import 'adapters.dart';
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
