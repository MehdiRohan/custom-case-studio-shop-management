export function slugifyText(value = '') {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function formatMoney(value, symbol = '$') {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return `${symbol}0.00`;
  return `${symbol}${num.toFixed(2)}`;
}

export function getErrorMessage(error, fallback = 'Operation failed') {
  if (!error) return fallback;
  if (typeof error === 'string') return error;
  return error.message || fallback;
}

export function moveItemInList(list, index, direction) {
  const targetIndex = index + direction;
  if (targetIndex < 0 || targetIndex >= list.length) {
    return list;
  }
  const next = [...list];
  const [moved] = next.splice(index, 1);
  next.splice(targetIndex, 0, moved);
  return next;
}
