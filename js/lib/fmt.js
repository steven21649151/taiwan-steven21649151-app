// 數字與日期格式工具

// 新台幣千分位：yen(2400) → "NT$2,400"
export function yen(n) {
  if (n == null || isNaN(n)) return '';
  return 'NT$' + Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// 「NT$2,400–3,700」／「NT$210」／「免費」／null
export function yenRange(cost) {
  if (!cost) return '';
  const { min, max } = cost;
  if (min == null && max == null) return '';
  if (min === 0 && max === 0) return '免費';
  if (min === max) return yen(min);
  return `${yen(min)}–${yen(max).replace('NT$', '')}`;
}

// 日期：2027-01-27 → 01/27
export function md(dateStr) {
  if (!dateStr) return '';
  return dateStr.slice(5).replace('-', '/');
}
