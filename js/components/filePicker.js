export function watchSelectedFile(input) {
  const picker = input.closest(".file-picker");
  const hint = picker.querySelector("[data-file-picker-hint]");
  const action = picker.querySelector(".file-picker-action");
  const defaultHint = hint.textContent;

  function refresh() {
    const file = input.files[0];
    hint.textContent = file?.name ?? defaultHint;
    action.textContent = file ? "Change" : "Browse";
  }

  input.addEventListener("change", refresh);
  return refresh;
}
