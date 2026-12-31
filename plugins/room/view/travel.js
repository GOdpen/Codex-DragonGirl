import { registerPins, markerLayer, pinLayout } from './city/markers.js';
export { pinLayout };
// 场所导航只在插件内切换三维根节点。住宅布置、楼层和撤销记录不复制到公共场所。
export function travelUI($, copy) {
  const canvas = $('apartment'),
    map = $('map'),
    pins = $('pins');
  registerPins(pins, copy);
  const buttons = Array.from(pins.querySelectorAll('[data-destination]'));
  const { project, highlight, bindFocus, labelSpace } = markerLayer(pins, canvas, buttons, $('tools'));
  let intent = null;
  // 仅给现有地点牌提供辅助阅读状态和排版优先级，路线在三维街道上绘制。
  function journey(id) {
    if (intent === id) return;
    intent = id;
    for (const button of buttons) {
      if (id && button.dataset.destination === id) button.setAttribute('aria-current', 'step');
      else button.removeAttribute('aria-current');
    }
  }
  // 加载与正常显示使用同一组地点名，取消后按仍然存在的场景恢复标题。
  function heading(place, waiting = false) {
    const title = place === 'home' ? copy.title : place === 'map' ? copy.city : copy[place];
    $('title').textContent = title;
    document.title = title;
    const back = place === 'home' && !waiting ? copy.back : copy.previous;
    $('back').setAttribute('aria-label', back);
  }
  // 切换开始时根据目标而非出发地点选取文案。
  const loadingText = {
    home: copy.loadingHome,
    map: copy.loadingMap,
    market: copy.loadingMarket,
    ramen: copy.loadingRamen,
  };
  // 先更新文字再显示状态，返回按钮始终可用。
  function loading(target) {
    const busy = Boolean(target);
    heading(target || document.body.dataset.location, busy);
    if (busy) $('travel-label').textContent = loadingText[target] ?? copy['enter_' + target];
    $('travel').hidden = !busy;
    canvas.setAttribute('aria-busy', String(busy));
    for (const el of [
      map,
      $('villa-floors'),
      $('qa'),
      $('people'),
      $('follow'),
      $('prefs'),
      $('floors'),
      $('lighting'),
      $('tools'),
      pins,
    ])
      el.inert = busy;
  }
  // 四个按钮复用楼层样式，切换别墅后同步当前楼层。
  function villa(view) {
    $('villa-floors').hidden = !view;
    for (const b of $('villa-floors').children)
      b.setAttribute('aria-pressed', String(b.dataset.villa === view));
  }
  // 各个页面使用同一个顶部栏，地图与室内视图的返回目标不同。
  function display(place, origin) {
    document.body.dataset.location = place;
    const home = place === 'home',
      city = place === 'map';
    heading(place);
    journey(null);
    $('floors').hidden = !home;
    villa(null);
    pins.hidden = !city;
    map.hidden = city;
    for (const button of buttons) button.toggleAttribute('data-origin', button.dataset.destination === origin);
    canvas.setAttribute('aria-label', home ? copy.help : city ? copy.mapHelp : copy.explore);
    canvas.setAttribute('aria-keyshortcuts', home ? 'W A S D Q E F' : 'W A S D Q E');
  }
  return { buttons, project, loading, display, villa, highlight, bindFocus, journey, labelSpace };
}
