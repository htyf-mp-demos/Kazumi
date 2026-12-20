// Native player indices are zero-based. Only the displayed bounds are one-based.
export function episodeRanges(count: number) {
  const size = count > 300 ? 100 : 50;
  const length = count > 50 ? Math.ceil(count / size) : 0;
  const clamp = (value: number) => Math.max(0, Math.min(length - 1, value));
  return {
    length,
    clamp,
    indexOf: (episode: number) => clamp(Math.floor(episode / size)),
    bounds(index: number) {
      const start = clamp(index) * size;
      return { start, end: Math.min(count, start + size) };
    },
  };
}

export function typicalEpisodeUnits(count: number, names: string[]) {
  if (!count) return 6;
  const samples = Array.from({ length: Math.min(count, 60) }, (_, index) => {
    const label = names[index]?.trim() || `第${index + 1}集`;
    return Array.from(label).reduce(
      (units, char) => units + (char.codePointAt(0)! >= 0x2e80 ? 1.6 : 1),
      0,
    );
  }).sort((a, b) => a - b);
  return samples[Math.floor(samples.length * 0.75)];
}

export function episodeGrid(width: number, scale: number, units: number) {
  const extent = Math.min(220, (units > 7.5 ? 136 : 108) * Math.max(1, scale));
  const columns = Math.max(1, Math.ceil(width / (extent + 8)));
  return {
    width: Math.max(0, (width - 8 * (columns - 1)) / columns),
    height: Math.max(52, 35 * scale + 16),
  };
}
