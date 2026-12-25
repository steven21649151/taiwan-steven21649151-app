// Google Maps 深層連結。這趟是自駕，沒指定就用開車導航；走路的路段才用步行。
export function mapsUrl(query, mode = 'car') {
  const travelmode = mode === 'walk' ? 'walking' : 'driving';
  return `https://www.google.com/maps/dir/?api=1&travelmode=${travelmode}&destination=${encodeURIComponent(query)}`;
}
// 在目前位置附近找（廁所、加油站、超商…）
export const nearbyUrl = (what) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(what)}`;
