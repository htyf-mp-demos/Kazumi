import { SourceHistoryUtf8Decoder } from '@/utils/source-history-utf8';
/** Keep the existing Source-compatible incremental decoder while bounding its
 * temporary JS number arrays for a complete native arraybuffer response. */
export function decodeSourceHttpChunk(
  decoder: SourceHistoryUtf8Decoder,
  bytes: Uint8Array,
  final = false,
): string {
  if (bytes.length === 0) return decoder.convert(bytes, final);
  const parts: string[] = [];
  for (let offset = 0; offset < bytes.length; offset += 65536) {
    const end = Math.min(bytes.length, offset + 65536);
    parts.push(
      decoder.convert(
        bytes.subarray(offset, end),
        final && end === bytes.length,
      ),
    );
  }
  return parts.join('');
}
