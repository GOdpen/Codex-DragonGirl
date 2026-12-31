// 地点、道具、动作与情绪共用同一个编号。两栋私人别墅只供手动参观。
export const outings = {
  ramen: ['noodles', 'bowl', 'yum'],
  market: ['browse', 'bag', 'happy'],
  cafe: ['latte', 'latte', 'calm'],
  tea: ['pearls', 'milkTea', 'yum'],
  bakery: ['tasteBread', 'croissant', 'yum'],
  breakfast: ['breakfast', 'steamer', 'yum'],
  burger: ['bite', 'burger', 'yum'],
  furniture: ['measure', 'tape', 'think'],
  fashion: ['tryOn', 'hanger', 'happy'],
  florist: ['bouquet', 'flowers', 'love'],
  pet: ['tease', 'catToy', 'love'],
  computer: ['testPad', 'controller', 'excited'],
  music: ['strum', 'ukulele', 'music'],
  gym: ['liftPair', 'weights', 'strong'],
  cinema: ['popcorn', 'popcorn', 'excited'],
  supermarket: ['compare', 'basket', 'think'],
  hospital: ['pulse', 'pulseMeter', 'heart'],
  bank: ['ticket', 'passbook', 'think'],
  central: ['flyKite', 'kite', 'happy'],
  sakura: ['catchPetals', 'petals', 'love'],
  aquarium: ['takePhoto', 'camera', 'excited'],
  funfair: ['pinwheel', 'windmill', 'excited'],
};
const publicPlaces = Object.keys(outings);

// 抽取尚未体验过的地点，不会一直在两家店之间折返。到店才记录，途中改道不消耗名额。
export function outingChoices(state, random) {
  const other = publicPlaces.filter((id) => id !== state.origin);
  const recent = Array.isArray(state.visited) ? state.visited : [];
  const fresh = other.filter((id) => !recent.includes(id));
  const list = fresh.length ? fresh : other;
  const offset = Math.floor(random() * list.length);
  return list.slice(offset).concat(list.slice(0, offset));
}

// 只存有限个已到达的公共地点编号，完成一轮后从最近一次到访重新起算。
export function rememberVisit(state, place) {
  if (!Object.hasOwn(outings, place)) return;
  const seen = new Set(
    Array.isArray(state.visited) ? state.visited.filter((v) => Object.hasOwn(outings, v)) : [],
  );
  seen.add(place);
  state.visited = seen.size >= publicPlaces.length ? [place] : [...seen];
}

// 到柜台先面朝设施。取到物品后转向同桌或过道，避免整场把道具挡在后脑勺和货架之间。
// 顺序与四条进店路线一致。公园和水族馆留出桥面、玻璃和同伴所在的方向。
const turnTo = {
  market: [-0.866, 1.33, -1.458, 1.26],
  cafe: [0.78, -0.88, 1.99, -1.92],
  tea: [0.88, -0.96, 0.42, -0.65],
  bakery: [0.58, -0.79, 0.09, -1.83],
  breakfast: [0.57, -1.08, 0.91, -1.21],
  burger: [-0.62, 0.75, -1.46, 1.84],
  furniture: [-0.94, 1.23, -1.32, 1.04],
  fashion: [0.294, 1.026, -1.19, -0.693],
  florist: [-0.581, -1.076, 0.478, 1.271],
  pet: [0.733, -0.96, -0.92, 1.2],
  computer: [0.94, -0.93, -1.138, 1.219],
  music: [-0.698, 0.591, 0.304, 1.286],
  gym: [0.831, -0.786, 0.421, -0.549],
  cinema: [0.978, -0.763, 1.012, -0.852],
  supermarket: [0.517, -0.614, 0.716, -0.881],
  hospital: [0.751, -0.974, -0.652, 0.913],
  bank: [-0.538, 0.749, -1.073, 0.981],
  aquarium: [1.227, -1.212, 1.906, -1.694],
  funfair: [-0.912, 0.745, -1.142, 1.296],
  central: [1.213, -1.374, 1.906, -1.736],
  sakura: [0.816, -0.927, 1.133, -1.21],
};
// 返回当前位置体验时的朝向，没有专属动作的私人住所保持参观站向。
export function leisureDirection(place, index) {
  return turnTo[place]?.[index];
}

// 只有用户主动定位才选择能看见动作的角度，正常入场和拖动都不抢镜头。
const closeups = {
  // 人物面对柜台时从斜前方看，留出碗、筷子和手提袋的位置。
  ramen: [2.188, 0.579],
  market: [0.129, 0.647],
  cafe: [1.12, 0.47],
  tea: [0.58, 0.46],
  bakery: [0.053, 0.465],
  breakfast: [1.209, 0.537],
  burger: [-0.614, 0.498],
  furniture: [-0.32, 0.555],
  fashion: [0.077, 0.447],
  florist: [-0.94, 0.49],
  pet: [1.63, 0.494],
  // 装机工作台横在前景，沿走道拍摄才能同时看见手柄与屏幕。
  computer: [1.311, 0.57],
  music: [-0.29, 0.41],
  gym: [1.163, 0.491],
  cinema: [0.67, 0.38],
  supermarket: [0.525, 0.661],
  hospital: [0.935, 0.445],
  bank: [-0.739, 0.461],
  central: [1.25, 0.674],
  sakura: [1.12, 0.811],
  aquarium: [0.89, 0.503],
  funfair: [-1.04, 0.599],
};
// 从当前场所取得定位角度，普通视角直接沿用相机状态。
export function experienceAngle(place) {
  return closeups[place] ?? null;
}
