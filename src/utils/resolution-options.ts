export const modes = [
  { value: 1, label: '关闭', description: undefined },
  { value: 2, label: '效率档', description: 'Anime4K S/M 模型，开销较低' },
  {
    value: 3,
    label: '质量档',
    description: 'Anime4K VL 模型，需要较强图形性能',
  },
] as const;
export const shaders = [
  { value: 1, label: '片段着色器', description: 'Anime4K 原版，兼容性最好' },
  { value: 2, label: '计算着色器', description: '画面与原版一致，通常更快' },
] as const;
