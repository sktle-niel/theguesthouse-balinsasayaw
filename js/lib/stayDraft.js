const DRAFT_KEY = "tgb-stay-preferences";
const CONSENT_KEY = "tgb-consent";
const LEGACY_KEY = "tgb-booking-draft";
const RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const FIELDS = ["property", "room", "checkin", "checkout", "adults", "children"];

export function initStayDraft(form, consentPanel) {
  const fields = FIELDS.map((name) => form.elements.namedItem(name)).filter(Boolean);
  function readConsent() {
    try { return localStorage.getItem(CONSENT_KEY); }
    catch { return null; }
  }

  function save() {
    const values = Object.fromEntries(fields.map((field) => [field.name, field.value]));
    try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(values)); }
    catch { /* Storage may be disabled. */ }
    try {
      if (readConsent() === "yes") {
        localStorage.setItem(DRAFT_KEY, JSON.stringify({ values, expiresAt: Date.now() + RETENTION_MS }));
      }
    } catch { /* The booking form still works without storage. */ }
  }

  function readSaved() {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null");
      if (readConsent() === "yes" && saved?.expiresAt > Date.now()) return saved.values;
      localStorage.removeItem(DRAFT_KEY);
    } catch { return null; }
    return null;
  }

  // Older drafts contained guest contact details and notes. Remove both copies.
  try { sessionStorage.removeItem(LEGACY_KEY); } catch { /* Storage may be disabled. */ }
  try { localStorage.removeItem(LEGACY_KEY); } catch { /* Storage may be disabled. */ }
  const saved = readSaved();
  let current = null;
  try { current = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || "null"); } catch { /* Ignore invalid drafts. */ }
  const values = current || saved;
  for (const field of fields) {
    if (typeof values?.[field.name] === "string") field.value = values[field.name];
  }
  form.addEventListener("change", (event) => {
    if (FIELDS.includes(event.target.name)) save();
  });

  if (consentPanel && !readConsent()) {
    consentPanel.hidden = false;
    consentPanel.addEventListener("click", (event) => {
      const choice = event.target.closest("[data-consent]")?.dataset.consent;
      if (choice !== "yes" && choice !== "no") return;
      try { localStorage.setItem(CONSENT_KEY, choice); } catch { /* Storage may be disabled. */ }
      consentPanel.hidden = true;
      save();
    });
  }
  return save;
}
