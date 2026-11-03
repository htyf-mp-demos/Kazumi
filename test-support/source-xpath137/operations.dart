import 'package:kazumi/services/plugin/xpath_rule_strategy.dart';
import 'package:kazumi/services/plugin/rule_engine_models.dart';
import 'package:kazumi/plugins/api_rule_config.dart';
import 'package:kazumi/plugins/anti_crawler_config.dart';
import 'package:kazumi/utils/episode_url.dart';
RuleExecutionConfig config(Map c)=>RuleExecutionConfig(pluginName:'fixture',baseUrl:c['baseUrl']??'',usePost:c['usePost']??false,searchMode:RuleMode.xpath,chapterMode:RuleMode.xpath,searchUrl:c['url']??'',searchList:'',searchName:'',searchResult:'',chapterRoads:'',chapterResult:'',searchApiConfig:ApiSearchConfig(),chapterApiConfig:ApiChapterConfig(),antiCrawlerConfig:AntiCrawlerConfig.fromJson({}));
Map describe(PreparedRuleRequest r)=>{'method':r.method,'url':r.url,'bodyType':r.bodyType,'bodyPairs':r.body is Map?[for(final e in (r.body as Map).entries)[e.key,e.value]]:null,'includeCookies':r.includeCookies};
Map executeOperation(Map input){try {Object? value;switch(input['op']){
case 'search':value=describe(const XPathRuleStrategy().prepareSearchRequest(config(input),input['keyword']??''));break;
case 'chapter':value=describe(const XPathRuleStrategy().prepareChapterRequest(config(input),input['raw']??''));break;
case 'episode':value=normalizeEpisodeUrl(input['baseUrl']??'',input['raw']??'');break;
case 'normalize':value=Uri.parse(input['url']).normalizePath().toString();break;
case 'inspect':final uri=Uri.parse(input['url']);value={'uri':uri.toString(),'host':uri.host,'scheme':uri.scheme,'hasScheme':uri.hasScheme,'hasAuthority':uri.hasAuthority,'path':uri.path};break;
case 'replaceQuery':final uri=Uri.parse(input['url']);final query={...uri.queryParameters,for(final e in input['pairs'])e[0] as String:e[1] as String};value=uri.replace(queryParameters:query).toString();break;
default:throw StateError('Unknown operation');}
return {'value':value};}catch(e){return {'error':e.toString()};}}
