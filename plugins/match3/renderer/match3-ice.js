// 棋盘共用一套静态矢量定义，只在冰封棋子上引用冰底和透明冰面，避免重复创建渐变与切面。
export function installIceArt(root) {
  root.insertAdjacentHTML('beforeend', `
    <svg class="match3-ice-art" width="0" height="0" aria-hidden="true">
      <defs>
        <!-- 浅冰背板透亮，深冰的边缘用两道切面表现厚度。 -->
        <linearGradient id="match3-ice-light-rim" x2=".28" y2="1">
          <stop stop-color="#a9faff"/><stop offset=".43" stop-color="#77defe"/><stop offset="1" stop-color="#38a9ec"/>
        </linearGradient>
        <linearGradient id="match3-ice-light-face" x1=".22" y1="0" x2=".72" y2="1">
          <stop stop-color="#e6ffff"/><stop offset=".47" stop-color="#a2eafa"/><stop offset="1" stop-color="#cdfbff"/>
        </linearGradient>
        <linearGradient id="match3-ice-dark-rim" x2=".18" y2="1">
          <stop stop-color="#70eaff"/><stop offset=".38" stop-color="#15aeff"/><stop offset=".76" stop-color="#157cec"/><stop offset="1" stop-color="#3655c8"/>
        </linearGradient>
        <linearGradient id="match3-ice-dark-face" x1=".19" y1="0" x2=".69" y2="1">
          <stop stop-color="#b3faff"/><stop offset=".32" stop-color="#43d2ff"/><stop offset=".72" stop-color="#40adfb"/><stop offset="1" stop-color="#91efff"/>
        </linearGradient>
        <linearGradient id="match3-ice-shine" x2=".42" y2="1">
          <stop stop-color="#fff"/><stop offset=".65" stop-color="#e1feff" stop-opacity=".35"/><stop offset="1" stop-color="#e1feff" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="match3-ice-glow">
          <stop stop-color="#fff"/><stop offset=".26" stop-color="#f5ffff" stop-opacity=".97"/><stop offset=".53" stop-color="#bdfcff" stop-opacity=".75"/><stop offset="1" stop-color="#6ae7ff" stop-opacity="0"/>
        </radialGradient>
        <path id="match3-ice-glint" d="M0 -10Q.9 -2.1 2.9 -1.5L8 0Q1.8 .9 1.2 3.2L0 10Q-.9 2-2.8 1.6L-8 0Q-1.8 -1 -1.2 -3.4Z" fill="#fff"/>
        <!-- 冰盖中心透出棋子原色，朝四边逐渐积霜，倒角反射贯穿棋子图案。 -->
        <radialGradient id="match3-ice-thick-glass" cx=".5" cy=".46" r=".59">
          <stop stop-color="#8ccfff" stop-opacity=".28"/>
          <stop offset=".55" stop-color="#76d8ff" stop-opacity=".36"/>
          <stop offset=".76" stop-color="#89edff" stop-opacity=".66"/>
          <stop offset=".9" stop-color="#e1ffff" stop-opacity=".88"/>
          <stop offset="1" stop-color="#8bdafa" stop-opacity=".65"/>
        </radialGradient>
        <radialGradient id="match3-ice-thin-glass" cx=".5" cy=".48" r=".6">
          <stop stop-color="#a0eaff" stop-opacity=".11"/>
          <stop offset=".57" stop-color="#aeedff" stop-opacity=".17"/>
          <stop offset=".83" stop-color="#bdffff" stop-opacity=".4"/>
          <stop offset="1" stop-color="#fff" stop-opacity=".67"/>
        </radialGradient>
        <linearGradient id="match3-ice-reflect" x1=".94" y1=".08" x2=".07" y2=".89">
          <stop stop-color="#fff" stop-opacity=".93"/>
          <stop offset=".18" stop-color="#f3ffff" stop-opacity=".66"/>
          <stop offset=".54" stop-color="#ecffff" stop-opacity=".18"/>
          <stop offset=".83" stop-color="#c2fcff" stop-opacity=".46"/>
          <stop offset="1" stop-color="#fff" stop-opacity=".79"/>
        </linearGradient>
        <linearGradient id="match3-ice-inner-rim" x1=".33" y1="0" x2=".55" y2="1">
          <stop stop-color="#ffffff"/><stop offset=".27" stop-color="#eefbff"/><stop offset=".56" stop-color="#8eeaff"/>
          <stop offset=".88" stop-color="#36aeef"/><stop offset="1" stop-color="#2274d6"/>
        </linearGradient>
        <path id="match3-ice-fault" d="M19 4L25 17 23 22 39 32 38 38 51 48 M24 20L15 22 5 32 M15 22L18 32 15 37 M38 32L47 28 53 19 60 16 65 5 M47 28L57 30 63 27 M96 50L84 53 74 66 63 65 58 75 45 80 40 95 M74 66L76 80 84 89 M85 52L81 42 85 34 M63 65L59 55 54 54 M58 75L63 83"/>
        <path id="match3-ice-fine" d="M25 17L35 12 37 6M18 32L28 35 32 40M51 48L55 43 63 45M53 19L52 12M74 65L70 56 74 49M45 80L36 77 32 70 25 67M40 91L32 87 27 89M76 80L85 75 88 70"/>
        <g id="match3-ice-frost-dot" fill="#f6ffff">
          <circle cx="0" cy="0" r="1.32"/><circle cx="2" cy="4.5" r=".66"/><circle cx="-3.9" cy="1" r=".45"/>
          <circle cx="-.7" cy="-3" r=".55"/><circle cx="4.8" cy="-.5" r=".83"/>
        </g>
        <g id="match3-ice-shimmer" fill="none" stroke="#fcffff" stroke-linecap="round">
          <path d="M-6 0H6M0 -6V6" stroke-width="1.3"/>
          <path d="M-3.2 -3.2L3.2 3.2M-3.2 3.2L3.2 -3.2" stroke-width=".82"/>
          <circle r="2.2" fill="#fff" stroke="none"/>
        </g>
        <g id="match3-ice-lid-two">
          <rect x="6" y="5" width="88" height="86" rx="12" fill="url(#match3-ice-thick-glass)"/>
          <!-- 厚冰底部两道蓝色棱边，表面一整片高光，中心保留可辨认的纹样。 -->
          <path d="M6 20L17 8 53 6 84 8 94 20 92 68 87 81 74 90 24 90 8 80Z M13 24L24 15 74 13 86 25 84 67 76 79 29 82 16 75Z" fill="#8eeaff" fill-opacity=".41" fill-rule="evenodd"/>
          <path d="M16 10L44 9 10 44 10 21ZM9 57L58 8 68 8 9 67ZM12 74L79 8 88 11 93 22 28 87 20 85ZM48 86L90 43 89 48 53 86Z" fill="url(#match3-ice-reflect)" opacity=".82"/>
          <path d="M12 47L12 21Q12 13 23 12L54 10 75 13Q86 14 88 25L89 47 87 69 78 82 57 85H28L15 78 11 61Z" fill="none" stroke="url(#match3-ice-inner-rim)" stroke-width="2.5" opacity=".94"/>
          <path d="M4 51L8 24 20 12 27 15 16 24 17 39 11 59ZM9 61L19 72 24 83 9 76ZM64 11L82 11 90 17 92 44 83 30 81 22ZM76 78L92 49 91 73 82 83 56 89Z" fill="#ddffff" opacity=".83"/>
          <path d="M5 30L14 12 36 7 20 17ZM9 73L20 77 31 88 15 84ZM72 12L84 16 90 25 86 14ZM80 77L90 57 87 75 64 84Z" fill="#fff"/>
          <path d="M11 60L15 75 25 84 66 85 76 81 87 69M92 44L94 55 92 66" fill="none" stroke="#d4fcff" stroke-width="1.5" stroke-linecap="round"/>
          <path d="M17 84L35 91 71 89 84 82 76 91 52 93 28 91Z" fill="#449deb" opacity=".8"/>
          <g opacity=".94">
            <use href="#match3-ice-frost-dot" transform="translate(19 35) rotate(55)"/>
            <use href="#match3-ice-frost-dot" transform="translate(72 70) rotate(90) scale(1.1)"/>
            <use href="#match3-ice-frost-dot" transform="translate(63 21) scale(.73)"/>
            <use href="#match3-ice-frost-dot" transform="translate(37 74) scale(.88)"/>
            <circle cx="79" cy="33" r="2" stroke="white" fill="#d4fbff" fill-opacity=".39" stroke-width=".8"/>
            <circle cx="25" cy="59" r="1.6" fill="#eaffff"/>
          </g>
          <g>
            <use href="#match3-ice-glint" transform="translate(19 20) scale(1.45)"/>
            <use href="#match3-ice-glint" transform="translate(82 73) scale(1.16)"/>
            <use href="#match3-ice-shimmer" transform="translate(77 19) scale(.84)"/>
            <use href="#match3-ice-glint" transform="translate(26 70) scale(.52)"/>
          </g>
        </g>
        <!-- 薄冰只留一圈浅色切边，断面一侧发白，另一侧投下细蓝影。 -->
        <g id="match3-ice-lid-one">
          <rect x="3.5" y="3" width="93" height="90.5" rx="12" fill="url(#match3-ice-thin-glass)"/>
          <path d="M6 27L28 7 45 6 7 44ZM7 61L64 6H74L7 71ZM27 90L93 24V39L41 90Z" fill="url(#match3-ice-reflect)" opacity=".62"/>
          <path d="M6 18L15 9 35 6 18 14 7 35ZM96 62L84 72 79 87 92 82ZM10 77L27 89 54 92 21 93Z" fill="#e5ffff" opacity=".8"/>
          <g>
            <g fill="none" stroke-linejoin="miter" stroke-linecap="round">
              <use href="#match3-ice-fault" stroke="#2477b1" opacity=".63" stroke-width="2.55"/>
              <use href="#match3-ice-fault" stroke="#ffffff" transform="translate(.72 .7)" stroke-width="1.85"/>
              <use href="#match3-ice-fine" stroke="#edffff" stroke-width=".92"/>
            </g>
            <path fill="#fff" d="M16 4L26 17 22 4ZM23 23L39 32 31 30ZM96 47L84 53 95 52ZM71 66L76 78 76 66ZM36 94L46 80 41 94ZM24 17L19 22 24 21Z"/>
          </g>
          <g>
            <use href="#match3-ice-glint" transform="translate(12 17) scale(.92)"/>
            <use href="#match3-ice-glint" transform="translate(88 82) scale(.86)"/>
            <use href="#match3-ice-frost-dot" transform="translate(81 21) scale(.75)"/>
            <use href="#match3-ice-frost-dot" transform="translate(17 68) rotate(26) scale(.81)"/>
          </g>
        </g>
        <g id="match3-ice-thin">
          <rect x="1.4" y="1.4" width="97.2" height="97.2" rx="15" fill="url(#match3-ice-light-rim)" stroke="#48ade1" stroke-width="2.6"/>
          <path d="M5 14L14 5 83 4 94 11 96 31 94 85 83 94 22 94 5 84Z" fill="#c5faff"/>
          <path d="M6 46L14 15 30 10 81 11 91 22 90 81 80 89 18 88 10 74Z" fill="url(#match3-ice-light-face)"/>
          <path d="M3 30L10 14 16 21 10 67 3 81ZM14 91L30 84 51 89 82 84 95 79 87 92 63 97 26 97Z" fill="#67cbee"/>
          <path d="M4 51L20 72 11 82ZM68 10L84 26 93 14 86 6ZM64 91L72 82 94 77 88 88Z" fill="#7dd5f2" opacity=".83"/>
          <path d="M7 36L25 11 46 9 9 50ZM11 69L71 10 84 12 90 18 22 87 12 82ZM48 87L89 46 89 54 56 88Z" fill="url(#match3-ice-shine)" opacity=".65"/>
          <path d="M4 66V17Q4 5 16 5L66 4M94 28L95 72 91 82M17 91L36 93 65 92" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/>
          <path d="M5 29L7 12 14 5 31 6 15 13ZM4 81L14 77 26 89 14 91ZM76 93L87 81 95 77 91 88Z" fill="#efffff"/>
        </g>
        <g id="match3-ice-solid">
          <rect x="1.5" y="1.5" width="97" height="97" rx="16" fill="url(#match3-ice-dark-rim)" stroke="#2665cd" stroke-width="3"/>
          <path d="M3 16L14 4 85 4 96 15 95 79 85 90 15 89 4 76Z" fill="#70eaff"/>
          <path d="M4 25L14 16 20 31 16 73 6 83ZM81 17L95 11 96 67 87 86 77 69Z" fill="#1aa1fa"/>
          <path d="M9 88L21 77 49 85 79 79 95 71 89 91 75 96 26 96Z" fill="#1985ed"/>
          <path d="M15 82L7 87 25 96 34 90ZM38 87L65 96 79 86 61 79ZM86 72L94 82 89 91 72 95Z" fill="#49c6ff"/>
          <path d="M14 8L75 7 89 14 93 39 85 77 72 88 27 88 11 78 8 23Z" fill="#b9faff"/>
          <path d="M21 12L72 10 85 17 90 34 84 74 72 83 27 84 14 75 12 27Z" fill="url(#match3-ice-dark-face)" stroke="#379deb" stroke-width="2.2"/>
          <path d="M12 27L24 14 47 12 28 29 20 63ZM43 13L73 12 84 18 30 80 15 71ZM58 81L85 51 83 63 68 82Z" fill="url(#match3-ice-shine)" opacity=".74"/>
          <path d="M3 47L8 14 18 6 33 4 22 19 12 24ZM4 67L15 57 14 80 6 86ZM74 7L89 7 95 16 96 35 86 27ZM73 88L92 63 94 73 88 86Z" fill="#a2f9ff"/>
          <path d="M5 69L13 82 30 92 17 92 7 85ZM95 39L86 53 92 69 96 63ZM65 95L86 90 92 80 79 88Z" fill="#d5fdff"/>
          <path d="M6 42V17Q6 6 18 6L54 5M64 5H74M89 10L94 18 94 31M13 78L26 86H53M65 86L76 84 86 75" stroke="#efffff" stroke-linecap="round" stroke-width="3.8" fill="none"/>
          <path d="M6 32L10 13 20 8 33 8 17 16ZM10 58L13 68 9 75ZM81 8L88 17 92 18 91 13ZM92 69L77 84 86 83Z" fill="#fff"/>
          <g fill="#e5ffff" opacity=".9"><circle cx="72" cy="24" r="4"/><circle cx="77" cy="33" r="1.8"/><circle cx="27" cy="70" r="2.5"/><circle cx="37" cy="75" r="1.7"/></g>
        </g>
        <!-- 碎片共用带棱线的三种形状，旋转时依然保留迎光面。 -->
        <g id="match3-ice-chip-a" stroke-linejoin="round">
          <path d="M-8 -14L9 -5 6 7 -2 13 -9 3Z" fill="#44b2fa" stroke="#3187d8" stroke-width="1.4"/>
          <path d="M-8 -14L9 -5 -1 1 -9 3Z" fill="#efffff"/>
          <path d="M-8 -14L-1 1 -2 13 -9 3Z" fill="#94f4ff"/>
          <path d="M9 -5L6 7 -2 13 -1 1Z" fill="#47d4fc"/>
          <path d="M9 -5L6 7 -2 13Z" fill="#2694eb"/>
          <path d="M-7 -13L-1 1 8 -5M-1 1L-2 11" stroke="#fff" stroke-width="1.4" fill="none"/>
        </g>
        <g id="match3-ice-chip-b" stroke-linejoin="round">
          <path d="M-4 -16L8 7 1 12 -8 8Z" fill="#6eeaff" stroke="#3e99e6" stroke-width="1.4"/>
          <path d="M-4 -16L8 7 -1 3Z" fill="#fff"/><path d="M-8 8L-1 3 8 7 1 12Z" fill="#349bee"/>
          <path d="M-4 -16L-1 3 -8 8Z" fill="#c8faff"/><path d="M1 11L-1 3 8 7" stroke="#fff" fill="none" stroke-width="1.3"/>
        </g>
        <g id="match3-ice-chip-c" stroke-linejoin="round">
          <path d="M-12 -3L0 -10 11 -3 4 10 -9 6Z" fill="#6bd9ff" stroke="#359deb" stroke-width="1.4"/>
          <path d="M-12 -3L0 -10 11 -3 -1 0Z" fill="#efffff"/><path d="M-1 0L4 10 11 -3Z" fill="#298fe7"/>
          <path d="M-1 0L-9 6 -12 -3Z" fill="#ceffff"/><path d="M-10 -3L-1 0 9 -3M-1 0L3 9" stroke="#fff" fill="none" stroke-width="1.4"/>
        </g>
      </defs>
    </svg>`);
}

// 仅引用本模块内的矢量素材，图形不参与指针命中和读屏。
function svg(tag, attributes) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, value);
  return element;
}

// 冰底、棋子原图、反光裂纹共用同一个下落节点。降级只替换切面，普通棋子不留冰层节点。
export function paintIce(tile, depth) {
  const sprite = tile.firstElementChild;
  if (Number(tile.dataset.ice ?? 0) === depth) return;
  if (!depth) {
    delete tile.dataset.ice;
    for (const layer of sprite.querySelectorAll('.match3-ice')) layer.remove();
    return;
  }
  tile.dataset.ice = depth;
  if (!sprite.querySelector('.match3-ice')) {
    const back = svg('svg', { class: 'match3-ice', viewBox: '0 0 100 100', 'aria-hidden': 'true' });
    back.append(svg('use', {}));
    const lid = back.cloneNode(true);
    lid.classList.add('match3-ice-lid');
    sprite.prepend(back);
    sprite.append(lid);
  }
  sprite.firstElementChild.firstElementChild.setAttribute('href', depth === 2 ? '#match3-ice-solid' : '#match3-ice-thin');
  sprite.lastElementChild.firstElementChild.setAttribute('href', depth === 2 ? '#match3-ice-lid-two' : '#match3-ice-lid-one');
}

// 各片冰晶分别记录飞出角度、距离、缩放、初始转角与形状。外层破裂时少量飞散。
const shards = [
  [-133, 49, 1.1, 15, 'a'], [-73, 41, .76, 29, 'b'], [-31, 47, .94, 51, 'c'], [11, 38, .58, 103, 'b'],
  [44, 47, .95, 141, 'a'], [85, 34, .48, 93, 'c'], [127, 46, .93, 213, 'b'], [167, 42, .62, 275, 'c'],
  [-104, 32, .38, -24, 'c'], [-11, 55, .33, 80, 'a'], [65, 56, .32, 22, 'b'], [-160, 58, .39, -24, 'b'],
  [151, 58, .3, 31, 'a'], [-50, 57, .31, -52, 'c'], [107, 56, .26, 0, 'c'], [-100, 58, .22, -61, 'b'],
];
const glints = [[-17, -47], [35, -39], [48, 25], [-32, 23], [-46, -7], [3, 48]];

// 轨迹只与冰层种类和碎片编号有关，在首次载入时计算一次，连消时复用。
function trajectories(crack) {
  const amount = crack ? .69 : 1;
  return shards.slice(0, crack ? 7 : shards.length).map(([angle, reach, scale, rotation, shape], i) => {
    const rad = (angle + (crack ? 18 : 0)) * Math.PI / 180;
    const frames = [];
    // 先向外飞散再受重力下坠，交错旋转并随时间缩小。
    for (let step = 0; step <= 10; step++) {
      const t = step / 10;
      const radius = reach * (.16 + 1.92 * (1 - (1 - t) ** 1.6) * amount);
      const x = Math.cos(rad) * radius;
      const y = Math.sin(rad) * radius - t * 68 + t * t * 129;
      const spin = rotation + (i % 2 ? 1 : -1) * (t - .25) * (135 + i * 11);
      const size = scale * amount * Math.min(1, .25 + 6 * t, 1.54 - t * 1.4);
      frames.push({ transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + spin + 'deg) scale(' + size + ')',
        opacity: Math.min(1, (1 - t) * 2.25) });
    }
    return { shape, frames };
  });
}
const outer = trajectories(true);
const inner = trajectories(false);

// 碎冰定位在本轮命中点，不跟着补位棋子移动。统一由棋盘特效层在换帧和退出时回收。
export function burstIce(layer, cell, crack) {
  const burst = svg('svg', { class: 'match3-ice-burst', viewBox: '-55 -55 110 110' });
  burst.style.left = cell.x + 'px';
  burst.style.top = cell.y + 'px';
  const glow = svg('circle', { r: 58, fill: 'url(#match3-ice-glow)' });
  burst.append(glow);
  glow.animate([{ opacity: 0, transform: 'scale(.23)' }, { opacity: 1, transform: 'scale(1.12)', offset: .32 },
    { opacity: 0, transform: 'scale(1.3)' }], { duration: 260, fill: 'forwards' });
  // 大面积道具命中时共用同一套冰晶素材和动画帧。
  for (const { shape, frames } of crack ? outer : inner) {
    const shard = svg('use', { href: '#match3-ice-chip-' + shape });
    burst.append(shard);
    shard.animate(frames, { duration: crack ? 385 : 520, fill: 'forwards' });
  }
  // 细碎星光错开闪现，保留冰面上的冷色反光。
  for (const [i, [x, y]] of glints.entries()) {
    const star = svg('use', { href: '#match3-ice-glint', x, y });
    burst.append(star);
    star.animate({ opacity: [0, 1, 0], transform: ['scale(.4)', 'scale(1.1)', 'scale(1.45)'] },
      { duration: 310, delay: 17 * i, fill: 'both' });
  }
  layer.append(burst);
}
