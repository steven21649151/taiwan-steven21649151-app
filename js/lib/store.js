// localStorage 包裝：所有 key 自動加上「tw3d.」前綴，跟同一個網站上的其他行程 App 分開。

export const LS_NS = 'tw3d.';

export const store = {
  getItem(k) { return localStorage.getItem(LS_NS + k); },
  setItem(k, v) { localStorage.setItem(LS_NS + k, v); },
  removeItem(k) { localStorage.removeItem(LS_NS + k); },
};
