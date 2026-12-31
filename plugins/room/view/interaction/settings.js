export const preferenceKeys = [
  'interactionEnabled',
  'interactionEmotion',
  'interactionSound',
  'interactionCloseup',
];

// 旧档缺键时沿用清单的开启默认值。宿主写入失败不能改变本轮实际生效的偏好。
export function readPrefs(settings) {
  return Object.fromEntries(preferenceKeys.map((key) => [key, settings?.[key] !== false]));
}

// 绑定四个偏好开关，写入期间锁定，销毁后忽略回执。
export function bindPrefs($, api, prefs, changed, failed) {
  let writing = false, closed = false;
  // 根据总开关和保存状态同步按钮及读屏属性。
  function render() {
    for (const key of preferenceKeys) {
      const button = $(key);
      button.disabled = writing || (key !== 'interactionEnabled' && !prefs.interactionEnabled);
      button.setAttribute('aria-checked', String(prefs[key]));
    }
  }
  // 等待宿主确认后再更新本地设置，失败时保留原值。
  async function commit(key) {
    if (closed || writing || $(key).disabled) return;
    const value = !prefs[key];
    writing = true;
    render();
    let saved = false;
    try {
      await api.preference(key, value);
      saved = true;
    } catch {
      if (!closed) failed();
    }
    writing = false;
    if (closed) return;
    if (saved) {
      prefs[key] = value;
      changed(key);
    }
    render();
  }
  for (const key of preferenceKeys) $(key).onclick = () => commit(key);
  render();
  return () => { closed = true; };
}
