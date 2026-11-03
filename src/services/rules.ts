import { PLUGIN_API_LEVEL, type PluginRule } from '@/collector';
import {
  validateApiSearchConfig,
  validateApiChapterConfig,
} from '@/collector/engine/api-stage';

/** Validate each stage separately so updates can preserve working parts of an
 * older rule even when its other stage was already incomplete. */
export function validateRuleSearch(rule: PluginRule) {
  if (rule.searchMode === 'api') {
    const c = rule.searchApiConfig;
    if (!c?.request?.url) {
      throw new Error('API 搜索请求 URL 不能为空');
    }
    validateApiSearchConfig(c);
  } else if (
    !rule.searchURL ||
    !rule.searchList ||
    !rule.searchName ||
    !rule.searchResult
  ) {
    throw new Error('XPath 搜索配置不完整');
  }
}
export function validateRuleChapter(rule: PluginRule) {
  if (rule.chapterMode === 'api') {
    const c = rule.chapterApiConfig;
    if (!c?.request?.url) {
      throw new Error('API 章节请求 URL 不能为空');
    }
    validateApiChapterConfig(c);
  } else if (!rule.chapterRoads || !rule.chapterResult) {
    throw new Error('XPath 章节配置不完整');
  }
}
export function validateRuleBase(rule: PluginRule) {
  if (!/^https?:\/\//i.test(rule.baseUrl)) {
    throw new Error('BaseURL 必须是 HTTP(S) 地址');
  }
}
/** 在存储/测试前校验规则；允许 XPath/API 混合模式，不把未支持 API 标记可用。 */
export function validateRule(rule: PluginRule) {
  if (!rule.name.trim()) {
    throw new Error('规则名称不能为空');
  }
  validateRuleBase(rule);
  if (
    !Number.isFinite(Number(rule.api)) ||
    Number(rule.api) > PLUGIN_API_LEVEL
  ) {
    throw new Error(`当前只支持规则 API ${PLUGIN_API_LEVEL} 及以下`);
  }
  validateRuleSearch(rule);
  validateRuleChapter(rule);
}
/** Source import acceptance is independent of the stricter editor validator above. */
export { parseSourceRuleInput as parseRuleInput } from '@/services/source-rule-import';
