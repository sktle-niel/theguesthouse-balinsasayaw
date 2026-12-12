import { requestApi } from "../lib/apiRequest.js?v=20261211.2";
import { initAdminBookingAlerts } from "./adminBookingAlerts.js?v=20261212.6";
import { initAdminEmailChange } from "./adminEmailChange.js?v=20261212.3";

const byId = (id) => document.getElementById(id);
const expiredMessage = "Session expired. Sign in again.";

export function initAdminAccount({ apiBase, onSignedIn, onSignedOut, notify }) {
  const login = byId("admin-login");
  const loginForm = byId("login-form");
  const boot = byId("admin-boot");
  const emailInput = byId("admin-email");
  const passwordInput = byId("admin-password");
  const mfaInput = byId("admin-mfa");
  const credentialsStep = byId("credentials-step");
  const mfaStep = byId("mfa-step");
  const loginSubmit = byId("login-submit");
  const loginBack = byId("login-back");
  const loginNote = byId("login-note");
  const loginForgot = byId("login-forgot");
  const loginError = byId("login-error");
  const accountMenu = byId("account-menu");
  const accountToggle = byId("account-toggle");
  const accountDialog = byId("account-info-dialog");
  const passwordDialog = byId("password-dialog");
  const passwordForm = byId("password-form");
  const passwordError = byId("password-error");
  const passwordSubmit = byId("password-submit");
  const passwordCancel = byId("password-cancel");
  const recoveryEmail = byId("recovery-email");
  const currentPassword = byId("current-password");
  const newPassword = byId("new-password");
  const confirmPassword = byId("confirm-password");
  const passwordCode = byId("password-code");
  const changeForgot = byId("change-forgot");
  const logoutButton = byId("logout-button");

  let signedIn = false;
  let signedInEmail = "";
  let ownerAuthEnabled = false;
  let loginChallenge = "";
  let passwordMode;
  let passwordChangeChallenge = "";
  const authTokenPattern = /^[A-Za-z0-9_-]{43}$/;
  const resetFragment = /^#reset=([A-Za-z0-9_-]{43})$/.exec(window.location.hash);
  let resetToken = resetFragment?.[1] ?? "";
  if (window.location.hash.startsWith("#reset=")) window.history.replaceState(null, "", window.location.pathname + window.location.search);
  let authStep = "credentials";

  function request(path, { method = "GET", body, signal, binary = false } = {}) {
    if (!apiBase) return Promise.reject(new Error("Owner sign-in is currently unavailable."));
    return requestApi(apiBase + path, {
      method, signal, cache: "no-store", credentials: "same-origin", referrerPolicy: "same-origin",
      headers: {
        Accept: binary ? "image/*" : "application/json",
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    }, { binary, fallback: "Request failed." });
  }

  function authRequest(endpoint, body) {
    return request("/api/admin/auth/" + endpoint, { method: "POST", body });
  }

  const emailChange = initAdminEmailChange({
    authRequest,
    currentEmail: () => signedInEmail,
    onChanged: (email) => {
      signOut();
      emailInput.value = email;
      notify("Email updated. Sign in with your new email address.");
    },
    onExpired: (message) => signOut(message),
  });

  const bookingAlerts = initAdminBookingAlerts({ request });

  function showAccountInformation() {
    accountMenu.open = false;
    byId("account-email").textContent = signedInEmail;
    void bookingAlerts.refresh();
    accountToggle.focus({ preventScroll: true });
    accountDialog.showModal();
  }

  function dismissAccountMenu(event) {
    if (accountMenu.open && !accountMenu.contains(event.target)) accountMenu.open = false;
  }

  function setAuthStep(step, focus = true) {
    authStep = step;
    const credentials = step === "credentials";
    credentialsStep.hidden = !credentials;
    mfaStep.hidden = credentials;
    loginBack.hidden = credentials;
    loginSubmit.textContent = credentials ? "Continue" : "Verify access";
    if (credentials) {
      loginChallenge = "";
      mfaInput.value = "";
      loginForm.elements.rememberDevice.checked = false;
    }
    loginNote.textContent = credentials
      ? "Sign in with your work email and password."
      : "Enter the verification code sent to your email.";
    loginError.textContent = "";
    if (focus) (credentials ? emailInput : mfaInput).focus();
  }

  function signIn(account, announce = false) {
    if (typeof account?.email !== "string" || !account.email.includes("@") || account.email.length > 254) {
      throw new Error("Could not verify this account.");
    }
    signedIn = true;
    signedInEmail = account.email;
    login.hidden = true;
    onSignedIn();
    if (announce) notify("You’re logged in.");
  }

  function closeMenu() {
    accountMenu.open = false;
  }

  function signOut(message = "") {
    signedIn = false;
    signedInEmail = "";
    byId("account-email").textContent = "";
    closeMenu();
    for (const dialog of [accountDialog, passwordDialog]) {
      if (dialog.open) dialog.close();
    }
    emailChange.close();
    onSignedOut();
    login.hidden = false;
    loginForm.reset();
    setAuthStep("credentials");
    loginError.textContent = message;
  }

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (loginSubmit.disabled || !ownerAuthEnabled) return;
    loginSubmit.disabled = true;
    loginBack.disabled = true;
    loginForgot.inert = true;
    try {
      if (authStep === "credentials") {
        const email = emailInput.value.trim().toLowerCase();
        const password = passwordInput.value;
        if (!emailInput.validity.valid || !password) {
          loginError.textContent = "Enter a valid email address and password.";
          return;
        }
        const data = await authRequest("login", { email, password });
        if (typeof data?.challenge !== "string" || !authTokenPattern.test(data.challenge)) {
          throw new Error("Could not verify the sign-in request.");
        }
        loginChallenge = data.challenge;
        passwordInput.value = "";
        setAuthStep("mfa");
        return;
      }

      if (!/^\d{6}$/.test(mfaInput.value)) {
        loginError.textContent = "Enter the six-digit verification code.";
        return;
      }
      const { account } = await authRequest("verify", {
        challenge: loginChallenge, code: mfaInput.value, rememberDevice: loginForm.elements.rememberDevice.checked,
      });
      loginChallenge = "";
      loginForm.reset();
      signIn(account, true);
    } catch (error) {
      loginError.textContent = error.message;
    } finally {
      loginSubmit.disabled = false;
      loginBack.disabled = false;
      loginForgot.inert = false;
    }
  });

  function setPasswordMode(mode) {
    passwordMode = mode;
    const forgot = mode === "forgot";
    const changing = mode === "change";
    const verifying = mode === "verify";
    for (const [field, visible] of [[recoveryEmail, forgot], [currentPassword, changing],
      [newPassword, changing || mode === "reset"], [confirmPassword, changing || mode === "reset"], [passwordCode, verifying]]) {
      field.parentElement.hidden = field.disabled = !visible;
      field.required = visible;
    }
    changeForgot.hidden = forgot;
    changeForgot.textContent = mode === "reset" ? "Request a new reset link" : "Forgot current password?";
    byId("password-dialog-title").textContent = {
      change: "Change password", forgot: "Request a password change", reset: "Set a new password", verify: "Verify password change",
    }[mode];
    byId("password-dialog-note").textContent = forgot
      ? "Enter your work email address to request a one-time reset link."
      : verifying
        ? "Enter the verification code sent to your account email."
        : "Use at least 12 characters. You’ll sign in again after saving.";
    passwordSubmit.textContent = {
      forgot: "Send reset link", change: "Send verification code", verify: "Verify and save", reset: "Save password",
    }[mode];
    return forgot ? recoveryEmail : changing ? currentPassword : verifying ? passwordCode : newPassword;
  }

  function openPasswordDialog(mode) {
    if (!ownerAuthEnabled) return;
    passwordForm.reset();
    passwordError.textContent = "";
    passwordChangeChallenge = "";
    const field = setPasswordMode(mode);
    recoveryEmail.value = signedInEmail || emailInput.value;
    if (accountDialog.open) accountDialog.close();
    if (!passwordDialog.open) passwordDialog.showModal();
    field.focus({ preventScroll: true });
  }

  passwordCancel.addEventListener("click", () => passwordDialog.close());
  passwordDialog.addEventListener("cancel", (event) => { if (passwordSubmit.disabled) event.preventDefault(); });
  passwordDialog.addEventListener("close", () => {
    if (passwordDialog.open) return;
    passwordForm.reset();
    resetToken = "";
    passwordChangeChallenge = "";
  });
  for (const [link, mode] of [[loginForgot, "forgot"], [changeForgot, "forgot"], [byId("open-change-password"), "change"]]) {
    link.addEventListener("click", (event) => { event.preventDefault(); openPasswordDialog(mode); });
  }
  passwordForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (passwordSubmit.disabled || !ownerAuthEnabled) return;
    const mode = passwordMode;
    if ((mode === "change" || mode === "reset") && newPassword.value !== confirmPassword.value) {
      passwordError.textContent = "The new passwords must match.";
      confirmPassword.focus();
      return;
    }
    passwordError.textContent = "";
    passwordSubmit.disabled = passwordCancel.disabled = changeForgot.inert = true;
    try {
      if (mode === "forgot") {
        await authRequest("forgot-password", { email: recoveryEmail.value.trim() });
        passwordDialog.close();
        notify("If the address matches an account, we’ll email a reset link.");
        return;
      }
      if (mode === "change") {
        const data = await authRequest("change-password/code", { current: currentPassword.value });
        if (typeof data?.challenge !== "string" || !authTokenPattern.test(data.challenge)) throw new Error("Could not verify the code request.");
        passwordChangeChallenge = data.challenge;
        currentPassword.value = confirmPassword.value = "";
        setPasswordMode("verify").focus({ preventScroll: true });
        return;
      }
      const resetting = mode === "reset";
      const body = resetting ? { token: resetToken } : { challenge: passwordChangeChallenge, code: passwordCode.value };
      const data = await authRequest(resetting ? "reset-password" : "change-password", { ...body, password: newPassword.value });
      if (data?.changed !== true) throw new Error("Could not verify the password update.");
      signOut();
      notify("Password updated. Sign in with your new password.");
    } catch (error) {
      if ((mode === "change" || mode === "verify") && error.status === 401) {
        signOut(error.message);
      } else passwordError.textContent = error.message;
    } finally {
      passwordSubmit.disabled = passwordCancel.disabled = changeForgot.inert = false;
    }
  });

  byId("open-change-email").addEventListener("click", (event) => {
    event.preventDefault();
    if (!ownerAuthEnabled || !signedIn) return;
    accountDialog.close();
    emailChange.open();
  });
  byId("open-account-info").addEventListener("click", showAccountInformation);
  document.addEventListener("click", dismissAccountMenu);
  document.addEventListener("focusin", dismissAccountMenu);
  accountMenu.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !accountMenu.open) return;
    event.preventDefault();
    accountMenu.open = false;
    accountToggle.focus();
  });
  logoutButton.addEventListener("click", async () => {
    if (!signedIn || logoutButton.disabled) return;
    logoutButton.disabled = true;
    try {
      await authRequest("logout");
      signOut();
      notify("You’re logged out.");
    } catch {
      notify("Could not sign out. Please try again.");
    } finally {
      logoutButton.disabled = false;
    }
  });
  for (const dialog of [accountDialog, passwordDialog]) {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  }

  loginBack.addEventListener("click", () => setAuthStep("credentials"));

  window.addEventListener("pagehide", ({ persisted }) => {
    if (!persisted) return;
    if (signedIn) signOut();
    else {
      loginForm.reset();
      setAuthStep("credentials", false);
      if (passwordDialog.open) passwordDialog.close();
    }
    resetToken = "";
    passwordChangeChallenge = "";
    passwordForm.reset();
  });

  // The spinner covers the session check; the sign-in page appears only if no session is found.
  function finishBoot() {
    boot.hidden = true;
    loginForm.setAttribute("aria-busy", "false");
    if (!signedIn) login.hidden = false;
  }

  function start() {
    if (!apiBase) {
      loginNote.textContent = "Owner sign-in is currently unavailable.";
      finishBoot();
      return;
    }
    void request("/api/admin/auth/config").then(async (data) => {
      ownerAuthEnabled = data.enabled === true;
      if (ownerAuthEnabled && !signedIn && authStep === "credentials") {
        loginForm.hidden = false;
        setAuthStep("credentials", false);
        if (resetToken) openPasswordDialog("reset");
        else {
          try { signIn((await request("/api/admin/auth/session")).account); }
          catch (error) { if (error.status !== 401) throw error; }
        }
      } else if (!ownerAuthEnabled) loginNote.textContent = "Owner sign-in is unavailable on this site.";
    }).catch(() => {
      loginNote.textContent = "Owner sign-in could not load. Refresh to try again.";
    }).finally(finishBoot);
  }

  window.addEventListener("pageshow", ({ persisted }) => { if (persisted) start(); });

  return {
    start, request, closeMenu,
    expire: () => signOut(expiredMessage),
  };
}
