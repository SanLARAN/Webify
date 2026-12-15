function parseCaptions(raw) {
  const seconds = (s) =>
    s
      .replace(',', '.')
      .split(':')
      .reduce((a, b) => a * 60 + Number(b), 0);
  const cues = [];
  for (const part of raw
    .replace(/^\uFEFF/, '')
    .replace(/\r/g, '')
    .split(/\n[ \t]*\n/)) {
    const lines = part.split('\n'),
      i = lines.findIndex((l) => l.includes('-->'));
    if (i < 0) continue;
    const times = lines[i].match(/^([\d:.,]+)\s+-->\s+([\d:.,]+)/);
    if (!times) continue;
    const a = seconds(times[1]),
      b = seconds(times[2]),
      text = lines
        .slice(i + 1)
        .join('\n')
        .trim();
    if (a >= 0 && b > a && Number.isFinite(b) && text) cues.push([a, b, text]);
  }
  return cues;
}
