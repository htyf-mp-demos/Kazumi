import {
  characterProfileFields,
  parseCharacterDetails,
} from '@/services/character-details';

it('matches canonical p1/v0 labeled fields, trim/name/image priorities and profile grouping', () => {
  const character = parseCharacterDetails({
    id: 3,
    name: ' 原名 ',
    images: { large: ' ', medium: ' /medium ' },
    infobox: [
      { key: '简体中文名', values: [' 中文名 '] },
      { key: '别名', value: [{ k: '英文名', v: ' Name ' }, '别称', null] },
      ...['性别', '生日', '年龄', '身高', '体重', '血型'].map(key => ({
        key,
        value: '值',
      })),
      { key: '引用来源', value: '来源' },
    ],
  });
  expect(character).toMatchObject({
    id: 3,
    name: '原名',
    nameCn: '中文名',
    image: '/medium',
    unstructuredInfo: '',
  });
  expect(character.fields[1].value).toBe('英文名：Name / 别称');
  expect(
    characterProfileFields(character).quick.map(field => field.key),
  ).toEqual(['性别', '生日', '年龄', '身高']);
  expect(
    characterProfileFields(character).more.map(field => field.key),
  ).toEqual(['别名', '体重', '血型']);
});
it('uses mirror text only when no valid structured field exists, preserving free lines and colon values', () => {
  const result = parseCharacterDetails({
    id: 2,
    info: '资料说明\r\n 性别： 男 \n别名: A:B\n备注',
    infobox: [
      { key: '', value: 'ignored' },
      { key: '空', value: null },
    ],
  });
  expect(result.fields).toEqual([
    { key: '性别', value: '男' },
    { key: '别名', value: 'A:B' },
  ]);
  expect(result.unstructuredInfo).toBe('资料说明\n备注');
  expect(
    parseCharacterDetails({
      infobox: [{ key: '生日', value: 1866 }],
      info: '不应混入',
    }).unstructuredInfo,
  ).toBe('');
  expect(parseCharacterDetails(null)).toMatchObject({
    id: 0,
    fields: [],
    image: '',
    summary: '',
  });
});
