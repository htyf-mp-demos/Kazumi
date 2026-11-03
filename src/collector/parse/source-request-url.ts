import { sourceUriHasRequestHost } from './source-uri';
/** Source checks successful Uri.tryParse, hasScheme and nonempty host. This
 * validates URI syntax; the actual HTTP transport can still reject the URI. */
export function hasSourceRequestHost(input: string): boolean {
  return sourceUriHasRequestHost(input);
}
