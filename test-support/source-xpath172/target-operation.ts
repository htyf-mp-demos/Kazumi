import {
  parseHtmlDocument,
  queryXPathNodes,
} from '@/collector/parse/xpath-html-parser';
import { querySourceXPath } from '@/collector/parse/source-xpath-select';
import { parsePluginRule } from '@/collector/models/plugin-rule';
import { SearchStage } from '@/collector/engine/search-stage';
import { RoadStage } from '@/collector/engine/road-stage';
import { detectsCaptchaChallenge } from '@/collector/anti-crawler/captcha-detector';

/** Exercise the actual target query/stage APIs; expected values come from the
 * separately executed original Dart VM,not this operation adapter. */
export function targetOperation(c: any): any {
  try {
    const rule = parsePluginRule({
      name: 'fixture',
      baseURL: 'https://fixture.test',
      searchList: c.searchList ?? '//li',
      searchName: c.searchName ?? './/a',
      searchResult: c.searchResult ?? './/a',
      chapterRoads: c.chapterRoads ?? '//ul',
      chapterResult: c.chapterResult ?? './/a',
      antiCrawlerConfig: c.anti ?? {},
    });
    if (c.op === 'query') {
      const root = parseHtmlDocument(c.html),
        context = c.context ? queryXPathNodes(root, c.context)[0] : root;
      const q = querySourceXPath(context, c.expression);
      return {
        success: true,
        nodes: q.nodes.map(n => ({
          type: n.nodeType,
          name: n.nodeType === 1 ? n.nodeName : null,
          text: n.textContent ?? '',
          html: n.toString(),
          attributes:
            n.nodeType === 1
              ? Object.fromEntries(
                  Array.from((n as Element).attributes).map(a => [
                    a.name,
                    a.value,
                  ]),
                )
              : {},
        })),
        attrs: q.attrs,
      };
    }
    if (c.op === 'search') {
      const p = new SearchStage().parseSearchTrace(rule, c.html);
      return {
        success: true,
        items: p.response.data,
        fragments: p.fragments,
        diagnostics: p.diagnostics,
      };
    }
    if (c.op === 'chapter')
      return { success: true, ...new RoadStage().parseRoadTrace(rule, c.html) };
    return {
      success: true,
      value: detectsCaptchaChallenge(c.html, rule.antiCrawlerConfig),
    };
  } catch (error) {
    return { success: false, error: String(error) };
  }
}
