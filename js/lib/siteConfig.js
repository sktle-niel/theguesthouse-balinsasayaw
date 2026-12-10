export const isLoopback = ["127.0.0.1", "localhost", "[::1]"].includes(window.location.hostname);

// Use window.location.origin once the new backend serves /api on this site.
export const API_BASE = null;
