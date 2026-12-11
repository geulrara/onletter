function filterLoginId(event) {
  const input = event.target;
  if (event.isComposing || !input.matches?.("input[data-login-id]")) return;
  const clean = (value) => value.replace(/[^A-Za-z0-9_-]/g, "");
  const value = input.value;
  if (clean(value) === value) return;
  const cursor = clean(value.slice(0, input.selectionStart)).length;
  input.value = clean(value);
  input.setSelectionRange(cursor, cursor);
}

document.addEventListener("input", filterLoginId, true);
document.addEventListener("compositionend", filterLoginId, true);
