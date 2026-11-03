/** Dart String.trim's whitespace set also includes NEXT LINE(U+0085). */
export function sourceTrim(value: string) {
  return value.replace(/^[\s\u0085]+|[\s\u0085]+$/g, '');
}
