import {
  parseApiChapterTrace,
  parseApiSearchTrace,
} from '@/collector/engine/api-stage';
import { parsePluginRule } from '@/collector/models/plugin-rule';

// Expected links come from the unchanged Flutter ApiRuleStrategy on Dart 3.13.7.
it('encodes malformed UTF-16 and punctuation in chapter URL templates', () => {
  const rule = parsePluginRule({
    name: 'fixture',
    baseURL: 'https://fixture.test',
    chapterApiConfig: { episodePage: { url: '/play/@episodeUrl' } },
  });
  expect(
    parseApiChapterTrace(
      {
        data: {
          roads: [
            {
              name: '线路',
              episodes: [
                { name: '坏', url: '\ud800' },
                { name: '好', url: 'ok' },
                { name: '符号', url: "a !'()*~ &" },
              ],
            },
          ],
        },
      },
      rule,
      'source',
    ),
  ).toEqual({
    roads: [
      {
        name: '线路',
        data: [
          'https://fixture.test/play/%EF%BF%BD',
          'https://fixture.test/play/ok',
          "https://fixture.test/play/a%20!'()*~%20%26",
        ],
        identifier: ['坏', '好', '符号'],
      },
    ],
    diagnostics: [],
  });
});

it('encodes malformed UTF-16 and punctuation in search source templates', () => {
  const rule = parsePluginRule({
    name: 'fixture',
    baseURL: 'https://fixture.test',
    searchApiConfig: { sourceTemplate: '/detail/@source' },
  });
  const result = parseApiSearchTrace(
    {
      data: [
        { name: 'A', url: 'x\ud800Z' },
        { name: 'B', url: "a !'()*~ &" },
      ],
    },
    rule,
  );
  expect(result.response.data).toEqual([
    { name: 'A', src: '/detail/x%EF%BF%BDZ' },
    { name: 'B', src: "/detail/a%20!'()*~%20%26" },
  ]);
  expect(result.diagnostics).toEqual([]);
});
