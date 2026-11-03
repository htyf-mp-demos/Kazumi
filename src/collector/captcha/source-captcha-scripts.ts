import templates from './source-captcha-templates.json';
import { sourceTrim } from '@/utils/source-string';
const escape = (value: string) =>
  value.replaceAll('\\', '\\\\').replaceAll("'", "\\'");
/** Byte-identical mobile Source scripts. Templates were emitted by unchanged
 * actual Dart controller methods; source-captcha/provenance.json binds originals,
 * explicit native adapters and results. Preserve Source replacement order. */
export const sourceCaptchaImageScript = (xpath: string, input = '') =>
  templates.image
    .replaceAll('{XPATH}', () => escape(xpath))
    .replaceAll('{INPUT_XPATH}', () => escape(input));
export const sourceCaptchaButtonScript = (xpath: string) =>
  templates.button.replaceAll('{XPATH}', () => escape(xpath));
export const sourceCaptchaCustomScript = (script: string) =>
  templates.custom
    .replaceAll('{SCRIPT_NONEMPTY}', sourceTrim(script) ? 'true' : 'false')
    .replaceAll('__SCRIPT__', () => script);
export const sourceCaptchaSubmitScript = (
  code: string,
  input: string,
  button: string,
) => {
  const values: Record<string, string> = {
    __CODE__: escape(code),
    __INPUT__: escape(input),
    __BUTTON__: escape(button),
  };
  // Dart interpolation is simultaneous; inserted values are never interpolated again.
  return templates.submit.replace(
    /__(?:CODE|INPUT|BUTTON)__/g,
    token => values[token],
  );
};
