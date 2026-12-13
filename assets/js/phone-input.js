function formatContactPhone(value = "") {
  const digits = value.replace(/\D/g, "");
  if (/^1[568]\d{2}/.test(digits)) {
    return [digits.slice(0, 4), digits.slice(4, 8)].filter(Boolean).join("-");
  }
  const prefixLength = digits.startsWith("02") ? 2 : 3;
  const prefix = digits.slice(0, prefixLength);
  const rest = digits.slice(prefixLength, prefixLength + 8);
  if (rest.length <= 3) return [prefix, rest].filter(Boolean).join("-");
  const middleLength = rest.length === 8 ? 4 : 3;
  return [prefix, rest.slice(0, middleLength), rest.slice(middleLength)].filter(Boolean).join("-");
}

document.addEventListener("input", ({ target }) => {
  if (!target.matches?.("input[data-contact-number]")) return;
  const value = target.value;
  const formatted = formatContactPhone(value);
  if (value === formatted) return;
  const before = value.slice(0, target.selectionStart).replace(/\D/g, "").length;
  target.value = formatted;
  let caret = 0;
  let digits = 0;
  while (caret < formatted.length && digits < before) {
    if (formatted[caret++] !== "-") digits++;
  }
  target.setSelectionRange(caret, caret);
}, true);
