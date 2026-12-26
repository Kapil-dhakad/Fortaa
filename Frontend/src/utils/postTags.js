/**
 * Parse raw comma/space-separated tags into normalized unique "#tag" strings.
 */
export function parseHashtagList(rawTags) {
  if (!rawTags || typeof rawTags !== 'string') return [];
  const seen = new Set();
  const out = [];
  rawTags
    .split(/[\s,]+/)
    .map((t) => t.trim())
    .filter(Boolean)
    .forEach((raw) => {
      const normalized = raw.startsWith('#') ? raw : `#${raw}`;
      const lower = normalized.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        out.push(normalized);
      }
    });
  return out;
}
