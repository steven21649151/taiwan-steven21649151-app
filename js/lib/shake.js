// 搖手機：好籤（籤筒打開時）和華麗版的竹葉雨共用。
// Android 直接就能用；iPhone 要先點一次按鈕同意，所以多一個 askShake()。
const supported = () => 'DeviceMotionEvent' in window && 'ontouchstart' in window;
let allowed = false;                 // 這次打開 App 已經同意過了

/** 要不要先問：新版 Chrome 也有 requestPermission，但預設就開著，所以再查一次實際狀態；iPhone 查不到，一律先問 */
export async function shakeNeedsAsk() {
  if (allowed || !supported() || typeof DeviceMotionEvent.requestPermission !== 'function') return false;
  try { return (await navigator.permissions.query({ name: 'accelerometer' })).state !== 'granted'; } catch { return true; }
}
export async function askShake() {
  try { allowed = (await DeviceMotionEvent.requestPermission()) === 'granted'; } catch { allowed = false; }
  return allowed;
}

/** 一秒內大力晃三下算「搖」；回傳停止監聽的函式 */
export function onShake(fn, force = 24) {
  let prev = null, hits = 0, t0 = 0;
  const read = (e) => {
    const a = e.accelerationIncludingGravity;
    if (!a || a.x == null) return;
    if (prev) {
      const jolt = Math.abs(a.x - prev.x) + Math.abs(a.y - prev.y) + Math.abs(a.z - prev.z);
      if (jolt > force) {
        const now = performance.now();
        if (now - t0 > 1000) { hits = 0; t0 = now; }
        if (++hits >= 3) { hits = 0; t0 = 0; fn(); }
      }
    }
    prev = { x: a.x, y: a.y, z: a.z };
  };
  window.addEventListener('devicemotion', read, { passive: true });
  return () => window.removeEventListener('devicemotion', read);
}
