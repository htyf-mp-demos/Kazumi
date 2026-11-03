import { parseApiChapterTrace } from '@/collector/engine/api-stage';
import { parsePluginRule } from '@/collector/models/plugin-rule';

const rule = (chapterApiConfig: object) =>
  parsePluginRule({
    name: 'fixture',
    baseURL: 'https://fixture.test',
    chapterApiConfig,
  });

// Expected output was captured from the unchanged Flutter ApiRuleStrategy.
it('continues through nested episodes when a query cannot be decoded', () => {
  expect(
    parseApiChapterTrace(
      {
        data: {
          roads: [
            {
              name: '线路',
              episodes: [
                { name: '一', url: 'a' },
                { name: '二', url: 'b' },
              ],
            },
          ],
        },
      },
      rule({ episodePage: { url: '/play?bad=%FF' } }),
      'source',
    ),
  ).toEqual({
    roads: [],
    diagnostics: [
      '线路 0 的剧集节点 0 解析失败: FormatException: Invalid UTF-8 byte (at offset 0)',
      '线路 0 的剧集节点 1 解析失败: FormatException: Invalid UTF-8 byte (at offset 0)',
      '线路节点 0 没有有效剧集，已跳过',
    ],
  });
});

it('continues through delimited episodes when a query cannot be decoded', () => {
  expect(
    parseApiChapterTrace(
      { names: '线路', episodes: '一$a#二$b' },
      rule({
        format: 'delimited',
        roadNamesPath: '$.names',
        roadEpisodesPath: '$.episodes',
        episodePage: { url: '/play?bad=%FF' },
      }),
      'source',
    ),
  ).toEqual({
    roads: [],
    diagnostics: [
      '线路 0 的剧集条目 0 解析失败: FormatException: Invalid UTF-8 byte (at offset 0)',
      '线路 0 的剧集条目 1 解析失败: FormatException: Invalid UTF-8 byte (at offset 0)',
      '线路 0 没有有效剧集，已跳过',
    ],
  });
});

it('trims Dart whitespace from delimited episode names', () => {
  expect(
    parseApiChapterTrace(
      {
        names: '\u0085线路\u0085',
        episodes: '\u0085第一集\u0085$\u0085/play/1\u0085',
      },
      rule({
        format: 'delimited',
        roadNamesPath: '$.names',
        roadEpisodesPath: '$.episodes',
      }),
      'source',
    ),
  ).toEqual({
    roads: [
      {
        name: '线路',
        data: ['https://fixture.test/play/1'],
        identifier: ['第一集'],
      },
    ],
    diagnostics: [],
  });
});

it('still reports an invalid template variable as a rule error', () => {
  expect(() =>
    parseApiChapterTrace(
      { data: { roads: [{ episodes: [{ url: 'a' }] }] } },
      rule({ episodePage: { url: '/play/@missing' } }),
      'source',
    ),
  ).toThrow('缺少模板变量 @missing');
});
