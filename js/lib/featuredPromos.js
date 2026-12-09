import { isLocalPreview } from "./siteConfig.js?v=20261207.22";

// Uploaded posters use a versioned public path. The staff token is never used in an image URL.
export function featuredPosterUrl(record, apiBase) {
  if (isLocalPreview && record.posterBlob instanceof Blob) return URL.createObjectURL(record.posterBlob);
  const expected = `/api/featured-promo-images/${record.property}?v=${record.revision}`;
  return Number.isSafeInteger(record.revision) && record.poster === expected ? new URL(expected, apiBase).href : "";
}
