import { RuleEngine } from '@/collector/engine/rule-engine';
import { SearchStage } from '@/collector/engine/search-stage';
import { HttpClient } from '@/collector/http/http-client';
import { parsePluginRule } from '@/collector/models/plugin-rule';

const rule = parsePluginRule({
  name: 'xpath-search-fixture',
  baseURL: 'https://fixture.test',
  searchURL: 'https://fixture.test/search?q=@keyword',
  searchList: '//ul/li',
  searchName: './/a',
  searchResult: './/a',
  antiCrawlerConfig: {
    enabled: true,
    captchaDetectType: 2,
    captchaDetectValue: 'verify please',
  },
});

afterEach(() => jest.restoreAllMocks());

it('returns valid XPath results when the page also mentions the configured challenge text', async () => {
  const http = new HttpClient();
  jest.spyOn(http, 'getText').mockResolvedValue({
    status: 200,
    text: '<html><p>verify please</p><ul><li><a href="/detail/1">动画</a></li></ul></html>',
  });
  const engine = new RuleEngine(new SearchStage(http));
  await expect(engine.search(rule, '动画')).resolves.toMatchObject({
    data: [{ name: '动画', src: '/detail/1' }],
  });
});

it('still identifies a challenge without valid results', async () => {
  const http = new HttpClient();
  jest.spyOn(http, 'getText').mockResolvedValue({
    status: 200,
    text: '<html><p>verify please</p></html>',
  });
  await expect(new RuleEngine(new SearchStage(http)).search(rule, '动画'))
    .rejects.toMatchObject({ name: 'CaptchaRequiredError' });
});

it('keeps verification when a configured captcha control is present alongside results', async () => {
  const http = new HttpClient();
  jest.spyOn(http, 'getText').mockResolvedValue({
    status: 200,
    text: '<html><p>verify please</p><button id="captcha">Verify</button><ul><li><a href="/detail/1">动画</a></li></ul></html>',
  });
  const withButton = {
    ...rule,
    antiCrawlerConfig: {
      ...rule.antiCrawlerConfig,
      captchaButton: "//button[@id='captcha']",
    },
  };
  await expect(new RuleEngine(new SearchStage(http)).search(withButton, '动画'))
    .rejects.toMatchObject({ name: 'CaptchaRequiredError' });
});

it('keeps verification when the configured XPath detector matches alongside results', async () => {
  const http = new HttpClient();
  jest.spyOn(http, 'getText').mockResolvedValue({
    status: 200,
    text: '<html><div id="challenge"></div><ul><li><a href="/detail/1">动画</a></li></ul></html>',
  });
  const structural = {
    ...rule,
    antiCrawlerConfig: {
      ...rule.antiCrawlerConfig,
      captchaDetectType: 1,
      captchaDetectValue: "//div[@id='challenge']",
    },
  };
  await expect(new RuleEngine(new SearchStage(http)).search(structural, '动画'))
    .rejects.toMatchObject({ name: 'CaptchaRequiredError' });
});
