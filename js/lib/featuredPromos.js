// Uploaded posters use a public, versioned image path.
export function featuredPosterUrl(record, apiBase) {
  if (!apiBase) return "";
  const expected = `/api/featured-promo-images/${record.property}?v=${record.revision}`;
  return Number.isSafeInteger(record.revision) && record.poster === expected ? new URL(expected, apiBase).href : "";
}
