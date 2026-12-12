const byId = (id) => document.getElementById(id);
const challengePattern = /^[A-Za-z0-9_-]{43}$/;
const emailPattern = /^[^\s@]+@[^\s@]+$/;

/**
 * Two-step administrator email change. Step one checks the current password and
 * sends a code to the current account email; step two submits that code. The server
 * binds the code to this session and the exact new address, then signs every session out.
 */
export function initAdminEmailChange({ authRequest, currentEmail, onChanged, onExpired }) {
  const dialog = byId("email-dialog");
  const form = byId("email-form");
  const newEmail = byId("new-email");
  const currentPassword = byId("email-current-password");
  const code = byId("email-code");
  const error = byId("email-error");
  const submit = byId("email-submit");
  const cancel = byId("email-cancel");
  let challenge = "";
  let requestedEmail = "";

  function showField(field, visible) {
    field.parentElement.hidden = field.disabled = !visible;
    field.required = visible;
  }

  function setStep(step) {
    const verifying = step === "verify";
    showField(newEmail, !verifying);
    showField(currentPassword, !verifying);
    showField(code, verifying);
    byId("email-dialog-title").textContent = verifying ? "Verify new email" : "Change email";
    byId("email-dialog-note").textContent = verifying
      ? `Enter the verification code sent to your current email to move sign-in to ${requestedEmail}. It expires in 10 minutes.`
      : "We’ll send a verification code to your current email. Check the new address carefully: sign-in codes go there after the change.";
    submit.textContent = verifying ? "Verify and save" : "Send verification code";
    (verifying ? code : newEmail).focus({ preventScroll: true });
  }

  function clear() {
    form.reset();
    error.textContent = "";
    challenge = requestedEmail = "";
  }

  function open() {
    clear();
    if (!dialog.open) dialog.showModal();
    setStep("request");
  }

  async function requestCode() {
    const email = newEmail.value.trim().toLowerCase();
    if (!newEmail.validity.valid || !emailPattern.test(email)) throw new Error("Enter a valid new email address.");
    if (email === currentEmail()) throw new Error("Enter an email address different from the current one.");
    const data = await authRequest("change-email/code", { current: currentPassword.value, email });
    if (typeof data?.challenge !== "string" || !challengePattern.test(data.challenge)) {
      throw new Error("Could not verify the code request.");
    }
    challenge = data.challenge;
    requestedEmail = email;
    currentPassword.value = "";
    setStep("verify");
  }

  async function confirmCode() {
    if (!/^\d{6}$/.test(code.value)) throw new Error("Enter the six-digit verification code.");
    const data = await authRequest("change-email", { challenge, code: code.value, email: requestedEmail });
    if (data?.changed !== true || data.email !== requestedEmail) throw new Error("Could not verify the email update.");
    const email = requestedEmail;
    dialog.close();
    onChanged(email);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    error.textContent = "";
    submit.disabled = cancel.disabled = true;
    try {
      await (challenge ? confirmCode() : requestCode());
    } catch (failure) {
      if (failure.status === 401) {
        dialog.close();
        onExpired(failure.message);
      } else error.textContent = failure.message;
    } finally {
      submit.disabled = cancel.disabled = false;
    }
  });
  cancel.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => { if (submit.disabled) event.preventDefault(); });
  dialog.addEventListener("click", (event) => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener("close", clear);

  return {
    open,
    close: () => { if (dialog.open) dialog.close(); },
  };
}
