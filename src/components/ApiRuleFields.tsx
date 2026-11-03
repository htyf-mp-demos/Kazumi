import { View } from 'react-native';
import {
  ChipPicker,
  EditorAnimatedSection,
  FormField,
} from '@/components/RuleEditorFields';
import type { ApiEditorDraft } from '@/utils/rule-editor';
export const editorMethods = [
  { label: 'GET', value: 'GET' },
  { label: 'POST', value: 'POST' },
];
const bodyTypes = [
  { label: '无', value: 'none' as const },
  { label: 'JSON', value: 'json' as const },
  { label: '表单', value: 'form' as const },
];
export function ApiRuleFields({
  kind,
  draft,
  onChange,
}: {
  kind: 'search' | 'chapter';
  draft: ApiEditorDraft;
  onChange: (patch: Partial<ApiEditorDraft>) => void;
}) {
  const search = kind === 'search',
    prefix = search ? '搜索' : '选集';
  const field = (
    key: keyof ApiEditorDraft,
    label: string,
    maxLines = 1,
    helper?: string,
  ) => (
    <FormField
      key={key}
      label={label}
      value={draft[key]}
      onChangeText={value => onChange({ [key]: value })}
      maxLines={maxLines}
      helper={helper}
    />
  );
  return (
    <View style={{ gap: 20 }}>
      <ChipPicker
        label={`${prefix}请求方法`}
        value={draft.method}
        options={editorMethods}
        onChange={method => onChange({ method })}
      />
      {field('url', `${prefix}请求地址（URL）`)}
      {field('headers', `${prefix}请求头（JSON）`, 4)}
      {field('query', `${prefix}查询参数（JSON）`, 4)}
      <ChipPicker
        label={`${prefix}请求体类型`}
        value={draft.bodyType}
        options={bodyTypes}
        onChange={bodyType => onChange({ bodyType })}
      />
      {draft.bodyType !== 'none'
        ? field('body', `${prefix}请求体（JSON）`, 5)
        : null}
      {search ? (
        <>
          {field('listPath', '搜索结果列表路径（JSONPath）')}
          {field('namePath', '条目名称路径（JSONPath，相对条目）')}
          {field('sourcePath', '条目来源路径（JSONPath，相对条目）')}
          {field(
            'sourceTemplate',
            '详情页地址模板（URL，可选）',
            1,
            '@source 替换为条目来源，如 https://site/GV@source',
          )}
        </>
      ) : (
        <>
          <ChipPicker
            label="选集响应格式"
            value={draft.format}
            options={[
              { label: '嵌套 JSON', value: 'nested' },
              { label: '分隔字符串', value: 'delimited' },
            ]}
            onChange={format => onChange({ format })}
          />
          <EditorAnimatedSection activeKey={draft.format}>
            <View style={{ gap: 16 }}>
              {draft.format === 'nested' ? (
                <>
                  {field(
                    'roadsPath',
                    '播放线路列表路径（JSONPath，留空表示单线路）',
                  )}
                  {field('roadNamePath', '线路名称路径（JSONPath，相对线路）')}
                  {field('episodesPath', '剧集列表路径（JSONPath，相对线路）')}
                  {field(
                    'episodeNamePath',
                    '剧集名称路径（JSONPath，相对剧集）',
                  )}
                  {field(
                    'episodeUrlPath',
                    '播放入口地址路径（JSONPath，使用播放页地址模板时可留空）',
                    1,
                    '从剧集对象读取交给 WebView 的地址，可以是播放页面或媒体直链。',
                  )}
                </>
              ) : (
                <>
                  {field('roadNamesPath', '线路名称串路径（JSONPath）')}
                  {field('roadEpisodesPath', '线路剧集串路径（JSONPath）')}
                  {field('roadSeparator', '线路分隔符')}
                  {field('episodeSeparator', '剧集分隔符')}
                  {field('fieldSeparator', '名称与地址分隔符')}
                </>
              )}
            </View>
          </EditorAnimatedSection>
          {field('variables', '响应变量（JSON：变量名 → JSONPath）', 5)}
          {field(
            'pageUrl',
            '播放页地址模板（URL，可选）',
            1,
            '可用变量：@source、@episodeUrl、@roadIndex/@episodeIndex（从 0 起）、@roadNumber/@episodeNumber（从 1 起）及响应变量。',
          )}
          {field(
            'pageQuery',
            '播放页查询参数（JSON）',
            5,
            '与地址模板可用变量相同，合并进最终 URL 的查询参数。',
          )}
        </>
      )}
    </View>
  );
}
