export type CharacterField = { key: string; value: string };
export type CharacterDetails = {
  id: number;
  name: string;
  nameCn: string;
  image: string;
  summary: string;
  fields: CharacterField[];
  unstructuredInfo: string;
};
const text = (value: unknown) =>
  typeof value === 'string' || typeof value === 'number'
    ? String(value).trim()
    : '';
const object = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
/** Canonical CharacterFullItem: /p1 values, /v0 value and mirror plain-text info. */
export function parseCharacterDetails(input: unknown): CharacterDetails {
  const raw = object(input) ?? {};
  let fields: CharacterField[] = [],
    unstructuredInfo = '';
  if (Array.isArray(raw.infobox))
    for (const value of raw.infobox) {
      const entry = object(value);
      if (!entry) continue;
      const key = text(entry.key),
        values = entry.values ?? entry.value;
      if (!key) continue;
      const parts = (Array.isArray(values) ? values : [values]).flatMap(
        value => {
          const item = object(value),
            content = text(item ? item.v : value),
            label = item ? text(item.k) : '';
          return content ? [label ? `${label}：${content}` : content] : [];
        },
      );
      if (parts.length) fields.push({ key, value: parts.join(' / ') });
    }
  if (!fields.length) {
    const remaining: string[] = [];
    for (const line of text(raw.info).split(/\r?\n/)) {
      if (!line.trim()) continue;
      const index = line.search(/[:：]/);
      if (index < 1) {
        remaining.push(line.trim());
        continue;
      }
      const key = line.slice(0, index).trim(),
        value = line.slice(index + 1).trim();
      if (key && value) fields.push({ key, value });
    }
    unstructuredInfo = remaining.join('\n');
  }
  const images = object(raw.images);
  return {
    id: typeof raw.id === 'number' ? raw.id : 0,
    name: text(raw.name),
    nameCn:
      text(raw.nameCN ?? raw.name_cn) ||
      fields.find(field => field.key === '简体中文名')?.value ||
      '',
    summary: text(raw.summary),
    fields,
    unstructuredInfo,
    image: images
      ? (['large', 'medium', 'small']
          .map(size => text(images[size]))
          .find(Boolean) ?? '')
      : '',
  };
}
export function characterProfileFields(character: CharacterDetails) {
  const fields = character.fields.filter(field => field.key !== '引用来源'),
    keys = new Set(['性别', '生日', '年龄', '身高', '体重', '血型']),
    quick = fields.filter(field => keys.has(field.key)).slice(0, 4);
  return {
    fields,
    quick,
    more: fields.filter(
      field => field.key !== '简体中文名' && !quick.includes(field),
    ),
  };
}
