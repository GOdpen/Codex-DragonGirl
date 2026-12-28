import { DOUBLE_ICE, GAME_VERSION, SINGLE_ICE, SIZE } from '../../plugins/match3/shared/match3.js';

// 第三版使用四色棋盘。保留一组可行交换，方便在新旧官方通道上核对向前迁移。
export function legacyMatch3() {
  const board = Array.from({ length: SIZE * SIZE }, (_, i) => (Math.floor(i / SIZE) + i % SIZE) % 4);
  board[11] = 1;
  return { version: 3, level: 1, points: 730, score: 730, board };
}

// 复用预览中的两步棋。交换 17、18 后，10 号红心带冰落到 26，再交换 19、27 使它消失。
export function frozenMatch3() {
  const { board } = legacyMatch3();
  const rows = [
    [3, 2, 1, SINGLE_ICE + 3, 2],
    [2, 3, DOUBLE_ICE, 1, 3],
    [1, 0, 3, 0, 2],
    [3, 0, 0, 2, 1],
    [SINGLE_ICE + 2, 1, 3, 1, 0],
  ];
  rows.forEach((row, y) => board.splice(y * SIZE, row.length, ...row));
  return { version: GAME_VERSION, level: 1, points: 0, score: 0, board };
}

// 首轮从上方补进单层冰绿尾和横向飞梭，次轮补三颗普通棋子，不追加意外连消。
export const iceRefills = [.02, .77, .09, .02, .7, .3, .8, .2, .5, .53];
