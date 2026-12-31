// 用原来手工街坊与地标的真实外沿定义旧城区。向四边各延伸半个原城区，中心保持不动。
export const oldBounds = [-26.354581308782844, 27.838939973186076, -17.71649122764567, 20.924850586186906];
export const cityBounds = oldBounds.map((edge, i) => edge + (edge - oldBounds[i ^ 1]) / 2);

// 坐标为朝街建筑和院落的共同外轮廓，招牌与台阶都要容纳在内。每个地点使用固定编号。
function plot(x, z, yaw, w, d, h, priority = 0) {
  return { x, z, yaw, w, d, h, priority, entry: [x + (Math.sin(yaw) * d) / 2, z + (Math.cos(yaw) * d) / 2] };
}
export const newLots = {
  // 两栋坐北岸的别墅各自朝向弯路，在靠水的一侧留后院。
  guga: plot(36, 5.88, Math.PI - 0.03, 7.83, 5.31, 2.56, 55),
  penguin: plot(cityBounds[1] - 8.55 / 2, 7.1, Math.PI, 8.55, 5.74, 2.55, 54),
  central: plot(1.042, 9.288, -0.071, 5.55, 3.78, 0.79, 58),
  funfair: plot(13.325, -12.054, -0.403, 6.12, 3.84, 5.62, 62),
  sakura: plot(-49, -17.77, Math.PI, 8.32, 5.5, 1.48, 46),
  aquarium: plot(-35, -16.6, Math.PI - 0.12, 7.46, 4.74, 3.27, 52),
  cafe: plot(28.27, 4.58, 3.51, 4.47, 3.52, 2.4),
  tea: plot(-36.269, -4.233, 0.10875, 4.7, 3.72, 2.02),
  bakery: plot(31.84, 16.6, -0.09, 4.9, 3.26, 2.17),
  breakfast: plot(-2.649, 20.424, 2.19973, 4.37, 3.67, 1.94),
  burger: plot(17.855, 21.881, 2.0965, 5.14, 4.01, 2.06),
  furniture: plot(cityBounds[0] + 3.6, -5.09, 0, 7.2, 5.8, 3.63, 36),
  fashion: plot(-24.534, 19.724, -1.42052, 5.27, 4.22, 2.59),
  florist: plot(-34.07, 2.591, 0.1617, 4.63, 3.71, 1.99),
  pet: plot(-48.772, 5.368, 0.16312, 5.13, 3.86, 2.18),
  computer: plot(-34.094, 13.272, 0.20918, 6.32, 4.86, 3.23, 25),
  music: plot(-46.627, 16.346, 0.2457, 5.23, 4.28, 2.75),
  gym: plot(19.129, 28.042, 0.03842, 6.24, 4.69, 2.57),
  cinema: plot(13.98, -20.784, -0.25594, 7.85, 6, 3.88, 33),
  supermarket: plot(-7.693, 25.893, 0.23941, 7.69, 5.19, 2.42, 34),
  hospital: plot(-14, cityBounds[3] - 6.15 / 2, Math.PI, 8, 6.15, 4.07, 48),
  bank: plot(-0.379, 34.789, 1.56553, 5.83, 4.93, 3.12, 27),
};

// 中央公园是唯一能在大地图直接穿过的地块。桥头、弧形花带和长椅对步行和模型使用同一组坐标。
export const parkBeds = [];
for (let i = 0; i < 48; i++) {
  const t = (i * Math.PI) / 24,
    x = Math.cos(t) * 2.468,
    z = Math.sin(t) * 1.689;
  if (Math.abs(x + 0.143 * z) >= 0.89 && Math.abs(z) >= 0.617) parkBeds.push({ i, x, z });
}
export const parkSeats = [-2.415, 2.415];
export const parkSign = { half: 0.928, z: newLots.central.d / 2 - 0.326 };

// 短牌和标题使用宿主语言，门头使用各店的原创字号。简繁体、英语、日语和韩语共用同一地点键。
function venue(cn, tw, en, ja, ko, color, shop, icon, hk = tw) {
  return { names: [cn, tw, hk, en, ja, ko], color, shop, icon };
}
export const venues = {
  guga: venue('咕嘎别墅', '咕嘎別墅', 'Guga Villa', 'グガの邸宅', '구가 빌라', '#995234', '咕嘎', 'villa'),
  penguin: venue(
    '企鹅别墅',
    '企鵝別墅',
    'Penguin Villa',
    'ペンギンの邸宅',
    '펭귄 빌라',
    '#34748d',
    '企鹅',
    'villa',
  ),
  central: venue('中央公园', '中央公園', 'Central Park', '中央公園', '중앙 공원', '#367348', '中央公园', 'park'),
  funfair: venue('游乐园', '遊樂園', 'Funfair', '遊園地', '놀이공원', '#ad4936', '星轮游乐园', 'wheel'),
  sakura: venue('樱花公园', '櫻花公園', 'Sakura Park', '桜公園', '벚꽃 공원', '#b44669', '樱花公园', 'bloom'),
  aquarium: venue('水族馆', '水族館', 'Aquarium', '水族館', '수족관', '#126d90', '洄游水族馆', 'fish'),
  cafe: venue('咖啡馆', '咖啡館', 'Café', 'カフェ', '카페', '#8a523b', '浮岸咖啡', 'coffee'),
  tea: venue('奶茶店', '奶茶店', 'Bubble tea', 'ミルクティー店', '밀크티 가게', '#a34d70', '春屿茶事', 'tea'),
  bakery: venue('面包店', '麵包店', 'Bakery', 'パン屋', '빵집', '#a05926', '麦穗面包', 'bread'),
  breakfast: venue('早餐店', '早餐店', 'Breakfast', '朝ごはん屋', '아침 식당', '#a73d25', '巷早·豆浆', 'bowl'),
  burger: venue('汉堡店', '漢堡店', 'Burgers', 'バーガー店', '버거 가게', '#b44223', '双层汉堡', 'burger'),
  furniture: venue('家具城', '傢俱城', 'Furniture', '家具店', '가구점', '#8e6031', '木里家居', 'sofa', '傢俬城'),
  fashion: venue('服装店', '服裝店', 'Apparel', '洋服店', '옷가게', '#805882', '折光制衣', 'shirt'),
  florist: venue('鲜花店', '鮮花店', 'Florist', '花屋', '꽃집', '#ad4361', '野枝花房', 'bloom'),
  pet: venue('宠物店', '寵物店', 'Pet shop', 'ペット店', '펫숍', '#9c5f38', '毛球小铺', 'paw'),
  computer: venue('电脑城', '電腦城', 'Electronics', 'パソコン店', '전자 상가', '#375897', '晶核数码', 'pc'),
  music: venue('乐器店', '樂器店', 'Instruments', '楽器店', '악기점', '#674791', '和弦乐器', 'music'),
  gym: venue('健身房', '健身房', 'Gym', 'ジム', '헬스장', '#286861', '动能健身', 'gym', '健身室'),
  cinema: venue('电影院', '電影院', 'Cinema', '映画館', '영화관', '#9e415f', '星幕影城', 'movie', '戲院'),
  supermarket: venue('超市', '超市', 'Supermarket', 'スーパー', '슈퍼마켓', '#327452', '禾田超市', 'cart'),
  hospital: venue('医院', '醫院', 'Hospital', '病院', '병원', '#257688', '滨河医院', 'med'),
  bank: venue('银行', '銀行', 'Bank', '銀行', '은행', '#335a89', '新湾银行', 'bank'),
};

// 新场所的加载文字保持简短，避免窄窗口中标题被截断。
export function placeLabels(index) {
  const i = index < 0 ? 3 : index,
    text = {};
  for (const [key, place] of Object.entries(venues)) {
    const title = place.names[i];
    text[key] = title;
    text['enter_' + key] = [
      '正在进入' + title + '…',
      '正在進入' + title + '…',
      '正在進入' + title + '…',
      'Entering ' + title + '…',
      title + 'に入っています…',
      title + ' 입장 중…',
    ][i];
  }
  text.villaFloors = ['别墅楼层', '別墅樓層', '別墅樓層', 'Villa floors', '邸宅の階', '빌라 층'][i];
  text.villaOutside = ['外观', '外觀', '外觀', 'Outside', '外観', '외관'][i];
  text.villaAll = ['剖面', '剖面', '剖面', 'Cutaway', '断面', '단면'][i];
  return text;
}
