export const isLocalPreview = ["127.0.0.1", "localhost"].includes(window.location.hostname);
// The loopback preview serves public API reads from the same origin.
export const API_BASE = isLocalPreview ? window.location.origin : "https://top-aquamarine-boar-39.hostingersite.com";
