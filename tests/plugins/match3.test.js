import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { AREA, COLUMN, DOUBLE_ICE, DRAGON, GAME_VERSION, PIECES, ROW, SINGLE_ICE, SIZE, basePiece,
  canSwap, findMove, iceLayers, isPower, levelProgress, levelTarget, migrateGame, newGame, playMove,
  restartLevel, roundScore, shuffle, validGame } from '../../plugins/match3/shared/match3.js';
import { Match3Store } from '../../plugins/match3/main/match3-store.js';
import { frozenMatch3, iceRefills, legacyMatch3 } from '../fixtures/match3.js';

// 固定补充序列，测试不受页面特效或其他进程消耗随机数的影响。
function sequence(seed = 12) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

// 交错排列的基础盘没有三连，也没有合法交换，可用少量改动构造各种消除。
function fixture(changes = {}) {
  const board = Array.from({ length: SIZE * SIZE }, (_, index) =>
    (Math.floor(index / SIZE) + index % SIZE) % PIECES.length);
  return { board: Object.assign(board, changes), score: 100, level: 1, points: 100, version: GAME_VERSION };
}

// 单独指定几个抽取结果，其余走固定序列，避免测试依赖随机运气。
function draws(...values) {
  const random = sequence();
  return () => values.length ? values.shift() : random();
}

// 每个百分位在三条入口各抽一次，直接核对边界，不使用带误差的概率断言。
test('开局、重玩和顶部补位都按单层 5%、双层 3%、道具 3%、普通 89% 互斥抽取', () => {
  for (let percentile = 0; percentile < 100; percentile++) {
    const roll = percentile / 100;
    const expected = percentile < 5 ? SINGLE_ICE : percentile < 8 ? DOUBLE_ICE : percentile < 11 ? ROW : 0;
    const opened = newGame(draws(roll, 0));
    const replay = restartLevel(opened, draws(roll, 0));
    const fill = playMove(fixture({ 0: ROW }), 0, 0, draws(roll, 0)).rounds[0];
    assert.deepEqual([opened, replay, fill].map(frame => frame.board[0]), [expected, expected, expected]);
    assert.ok(validGame(opened) && validGame(replay));
  }
  // 抽中道具时再独立区分两种飞梭、徽章和祝福，均不带冰。
  for (const [i, power] of [ROW, COLUMN, AREA, DRAGON].entries()) {
    const game = newGame(draws(.09, i / 4));
    assert.equal(game.board[0], power);
    assert.equal(iceLayers(power), 0);
  }
});

// 初始盘允许带冰与道具，仍不允许预先存在的消除线。
test('冰下与未结冰的同色棋子一起配色，三个同类道具不会自行消除', () => {
  const random = sequence();
  assert.equal(PIECES.length, 4);
  for (let round = 0; round < 80; round++) {
    const game = newGame(random);
    assert.ok(validGame(game));
    assert.ok(game.board.every(piece => isPower(piece) || basePiece(piece) < ROW));
  }
  assert.ok(validGame(fixture({ 0: ROW, 1: ROW, 2: ROW })));
  assert.ok(!validGame(fixture({ 0: 1, 1: SINGLE_ICE + 1, 2: DOUBLE_ICE + 1, 3: DRAGON })));
  assert.ok(!validGame(fixture({ 0: DOUBLE_ICE + 4, 1: DRAGON })));
  assert.ok(!validGame(fixture({ 0: SINGLE_ICE + .5, 1: ROW })));
});

// 不能通过相邻普通棋子、道具、点按或移动提示绕开冰封状态。
test('冰封棋子不能主动或被动换位，但能被普通棋子凑成的三连命中并随列下落', () => {
  const game = frozenMatch3();
  const original = structuredClone(game);
  assert.ok(validGame(game));
  for (const [first, second] of [[10, 9], [9, 10], [10, 10], [3, 4], [4, 3]]) {
    assert.equal(canSwap(game.board, first, second), false);
    assert.equal(playMove(game, first, second), null);
  }
  for (const power of [ROW, COLUMN, AREA, DRAGON]) {
    const next = fixture({ 0: power, 1: SINGLE_ICE + 1 });
    assert.equal(playMove(next, 0, 1), null);
    assert.equal(playMove(next, 1, 0), null);
  }
  // 同一个原本可成三连的交换，只要任一端结冰就不能作为合法移动提示。
  const possible = fixture({ 25: 1 });
  assert.ok(canSwap(possible.board, 19, 27));
  for (const ice of [SINGLE_ICE, DOUBLE_ICE]) {
    const locked = fixture({ 25: 1, 19: ice + 1 });
    assert.equal(canSwap(locked.board, 19, 27), false);
    assert.equal(canSwap(locked.board, 27, 19), false);
  }
  const random = draws(...iceRefills);
  const first = playMove(game, 17, 18, random);
  assert.deepEqual(game, original);
  assert.equal(first.rounds.length, 1);
  const [frame] = first.rounds;
  assert.deepEqual(frame.cleared, [18, 26]);
  assert.deepEqual(frame.cracked, [10]);
  assert.deepEqual(frame.broken, []);
  assert.equal(frame.drops[26], 2);
  assert.equal(frame.board[26], SINGLE_ICE);
  assert.equal(frame.board[10], SINGLE_ICE + 3);
  assert.equal(frame.board[2], ROW);
  assert.equal(first.game.score, 6);
  assert.ok(validGame(first.game));
  const second = playMove(first.game, 19, 27, random);
  assert.deepEqual(second.rounds[0].broken, [26]);
  assert.deepEqual(second.rounds[0].cracked, []);
  assert.deepEqual(second.rounds[0].cleared, [25, 26, 27]);
  assert.equal(second.game.score, 15);
  assert.ok(validGame(second.game));
});

// 双祝福清盘后让新棋子形成交叉消除，交点上的厚冰必须和奖励分别保留。
test('补位连消的交点是双层冰时，徽章改在实际消除的格子生成', () => {
  const { board } = fixture({ 25: 1, 27: DOUBLE_ICE + 1, 35: 1, 43: 1, 51: 2 });
  const rolls = [];
  // 按补位的列顺序依次指定冰层和底色，以实际规则完成两轮结算。
  for (let col = 0; col < SIZE; col++) {
    for (let i = board.length - SIZE + col; i >= 0; i -= SIZE)
      rolls.push(iceLayers(board[i]) ? .06 : .8, (basePiece(board[i]) + .5) / PIECES.length);
  }
  const { rounds } = playMove(fixture({ 0: DRAGON, 1: DRAGON }), 0, 1, draws(...rolls));
  assert.deepEqual(rounds[0].board, board);
  assert.deepEqual(rounds[1].cracked, [27]);
  assert.deepEqual(rounds[1].awarded, [AREA]);
  assert.equal(rounds[1].board[25], AREA);
  assert.equal(rounds[1].board[43], SINGLE_ICE + 1);
});

// 横竖道具与徽章重叠命中时，厚冰只掉一层，薄冰和图案只记一次消除。
test('道具连锁按冰下颜色与实际命中去重，祝福和双头像也遵守冰层规则', () => {
  const game = fixture({ 26: ROW, 28: AREA, 29: COLUMN, 21: DOUBLE_ICE + 1, 37: SINGLE_ICE + 1 });
  const [round] = playMove(game, 26, 26, sequence()).rounds;
  assert.deepEqual(round.cracked, [21]);
  assert.deepEqual(round.broken, [37]);
  assert.equal(round.score, game.score + 54);
  assert.ok(!round.cleared.includes(21));
  assert.equal(round.board[61], SINGLE_ICE + 1);
  assert.equal(round.drops[61], 5);
  for (const other of [1, DRAGON]) {
    const next = fixture({ 0: DRAGON, 1: other, 5: DOUBLE_ICE + 1, 9: SINGLE_ICE + 1, 12: DOUBLE_ICE + 2 });
    const [hit] = playMove(next, 0, 1, sequence()).rounds;
    assert.deepEqual(hit.cracked, other === DRAGON ? [5, 12] : [5]);
    assert.deepEqual(hit.broken, [9]);
    assert.equal(hit.cleared.includes(5), false);
  }
});

// 无论补位随机数是否异常，洗牌后都应该能实际换位，不能把冰封格当成提示。
test('密集冰层洗牌后仍有可行交换，常规洗牌保留冰色和层数', () => {
  const board = fixture({ 0: SINGLE_ICE, 8: DOUBLE_ICE + 1, 22: SINGLE_ICE }).board;
  assert.deepEqual([...shuffle(board, sequence())].sort(), [...board].sort());
  for (const roll of [0, .06, .09, .7]) {
    const game = newGame(() => roll);
    const move = findMove(game.board);
    assert.ok(validGame(game));
    assert.ok(move.every(index => !iceLayers(game.board[index])));
    assert.ok(canSwap(game.board, ...move));
  }
});

// 第三版已经有新难度的本关进度，升级不能按旧比例再换算或随机覆盖已有棋子。
test('第三版存档升级只改版本号，冰层和进度可以完整落盘和重开', async context => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dg-match3-ice-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const store = new Match3Store(directory);
  const old = { ...legacyMatch3(), level: 2, score: 3500, points: 1000 };
  await writeFile(store.file, JSON.stringify(old));
  const { game } = await store.command('match3-open');
  assert.deepEqual(game, { ...old, version: GAME_VERSION });
  assert.equal(migrateGame({ ...old, board: frozenMatch3().board }), null);
  assert.equal(migrateGame({ ...old, version: GAME_VERSION + 1 }), null);
  const next = playMove(frozenMatch3(), 17, 18, draws(...iceRefills)).game;
  await store.save(next);
  const restored = new Match3Store(directory);
  assert.deepEqual((await restored.command('match3-open')).game, next);
  assert.deepEqual(await restored.command('match3-move', { first: 26, second: 25 }), { game: next, rounds: [] });
  assert.deepEqual(JSON.parse(await readFile(store.file, 'utf8')), next);
});

// 耐玩难度的目标、连消上限、精确过关和重玩本关均与累计得分独立。
test('耐玩难度按 3 分计分、自动过关且重玩只清空本关进度', () => {
  assert.deepEqual(levelProgress({ level: 1, points: 0 }), { level: 1, completed: 0, points: 0, target: 2500 });
  assert.equal(levelTarget(2), 2800);
  assert.equal(levelTarget(19), 7900);
  assert.equal(levelTarget(20), 8000);
  assert.equal(levelTarget(50), 8000);
  assert.deepEqual([0, 1, 2, 3, 63].map(index => roundScore(3, index)), [9, 18, 27, 27, 27]);
  const game = { ...fixture({ 25: 1, 28: 1 }), score: 2488, points: 2488 };
  const result = playMove(game, 19, 27, sequence());
  assert.equal(result.game.board[27], ROW);
  assert.equal(result.game.score, 2500);
  assert.deepEqual(levelProgress(result.game), { level: 2, completed: 1, points: 0, target: 2800 });
  const overflow = playMove({ ...game, points: 2495 }, 19, 27, sequence()).game;
  assert.deepEqual(levelProgress(overflow), { level: 2, completed: 1, points: 7, target: 2800 });
  const replayed = restartLevel(overflow, sequence(99));
  assert.deepEqual(levelProgress(replayed), { level: 2, completed: 1, points: 0, target: 2800 });
  assert.equal(replayed.score, overflow.score);
  assert.notDeepEqual(replayed.board, overflow.board);
  assert.ok(validGame(replayed));
});

// 选中、跨行、跨列和不能构成三连的交换均不影响原局。
test('拒绝非法交换和不稳定存档，死盘洗牌后可继续交换', () => {
  const game = fixture();
  assert.equal(findMove(game.board), null);
  assert.ok(!validGame(game));
  const copy = structuredClone(game);
  for (const [first, second] of [[0, 0], [0, 1], [7, 8], [1, 10], [-1, 0], [0, 64], [0.1, 1.1]])
    assert.equal(playMove(game, first, second), null);
  assert.deepEqual(game, copy);
  const shuffled = shuffle(game.board, sequence());
  assert.ok(validGame({ ...game, board: shuffled }));
  assert.deepEqual([...shuffled].sort(), [...game.board].sort());
  assert.ok(validGame({ ...game, board: shuffle(game.board, () => 0) }));
  assert.ok(!validGame(fixture({ 0: DOUBLE_ICE + PIECES.length })));
  assert.ok(!validGame(fixture({ 0: 1, 1: 1, 2: 1, 3: DRAGON })));
});

// 横竖四连、五连、T 型和 L 型分别产生唯一的奖励。
test('四连生成飞梭，五连生成龙娘头像，T 和 L 型生成徽章', () => {
  for (const [changes, expected] of [
    [{ 25: 1, 28: 1 }, ROW],
    [{ 25: 1, 28: 1, 29: 1, 30: 0 }, DRAGON],
    [{ 25: 1, 35: 1, 43: 1, 51: 2 }, AREA],
    [{ 28: 1, 35: 1, 43: 1, 51: 2 }, AREA],
  ]) {
    const game = fixture(changes);
    assert.ok(validGame(game));
    const result = playMove(game, 19, 27, sequence());
    assert.deepEqual(result.rounds[0].awarded, [expected]);
    assert.deepEqual(result.rounds[0].board.filter(isPower), [expected]);
    assert.ok(validGame(result.game));
  }
  const vertical = fixture({ 25: 1, 28: 1 });
  vertical.board = vertical.board.map((_, index, board) => board[(index % SIZE) * SIZE + Math.floor(index / SIZE)]);
  // 纵向奖励在交换格生成，随后随下方空格下落一行。
  assert.equal(playMove(vertical, 26, 27, sequence()).rounds[0].board[35], COLUMN);
});

// 单点直接使用，拖动则按新落点使用；角落的范围效果不绕到另一边。
test('飞梭与徽章可原地或移位使用，头像必须交换选色', () => {
  const game = fixture({ 0: ROW, 63: AREA });
  assert.deepEqual(playMove(game, 0, 0, sequence()).rounds[0].cleared, [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(playMove(game, 0, 8, sequence()).rounds[0].cleared, [8, 9, 10, 11, 12, 13, 14, 15]);
  assert.deepEqual(playMove(game, 63, 63, sequence()).rounds[0].cleared, [63, 54, 55, 62]);
  assert.equal(playMove(fixture({ 0: DRAGON }), 0, 0), null);
});

// 每个命中区域独立触发，交点在单轮中只计一次。
test('横向飞梭触发徽章和纵向飞梭，重合格去重计分', () => {
  const game = fixture({ 26: ROW, 28: AREA, 29: COLUMN });
  const result = playMove(game, 26, 26, sequence());
  const first = result.rounds[0];
  assert.deepEqual(first.cleared.sort((left, right) => left - right),
    [5, 13, 19, 20, 21, 24, 25, 26, 27, 28, 29, 30, 31, 35, 36, 37, 45, 53, 61]);
  assert.equal(first.score, game.score + 57);
  assert.equal(first.drops.length, 64);
  assert.ok(validGame(result.game));
});

// 五连道具只选择交换目标的颜色，其他道具不参与普通配色。
test('龙娘祝福消除指定颜色，两个头像交换清全盘', () => {
  const game = fixture({ 0: DRAGON });
  const result = playMove(game, 0, 1, sequence());
  const targets = game.board.flatMap((piece, index) => index === 0 || piece === 1 ? [index] : []);
  assert.deepEqual(result.rounds[0].cleared.sort((left, right) => left - right), targets);
  assert.equal(playMove(fixture({ 0: DRAGON, 1: DRAGON }), 0, 1, sequence()).rounds[0].cleared.length, 64);
});

// 校验主进程给出的起点、方向和边缘裁剪，前端无需用棋子图案反推命中范围。
test('飞梭与徽章回放使用实际落点和命中格', () => {
  for (const [game, first, second, piece, hits] of [
    [fixture({ 26: ROW }), 26, 34, ROW, [32, 33, 34, 35, 36, 37, 38, 39]],
    [fixture({ 30: COLUMN }), 30, 31, COLUMN, [7, 15, 23, 31, 39, 47, 55, 63]],
    [fixture({ 27: AREA }), 27, 27, AREA, [18, 19, 20, 26, 27, 28, 34, 35, 36]],
    [fixture({ 63: AREA }), 63, 63, AREA, [54, 55, 62, 63]],
  ]) {
    const result = playMove(game, first, second, sequence());
    assert.deepEqual(result.rounds[0].effects, [{ piece, origin: second, hits, wave: 0 }]);
    assert.deepEqual(Object.keys(result.game).sort(), ['board', 'level', 'points', 'score', 'version']);
  }
});

// 同一轮按实际波次记录连锁，即使相交也只触发一次，链式祝福沿用规则选出的颜色。
test('道具连锁回放记录唯一的起点、波次、命中格和祝福目标色', () => {
  const game = fixture({ 26: ROW, 28: AREA, 29: COLUMN, 45: DRAGON });
  const { cleared, effects } = playMove(game, 26, 26, sequence()).rounds[0];
  assert.deepEqual(effects, [
    { piece: ROW, origin: 26, hits: [24, 25, 26, 27, 28, 29, 30, 31], wave: 0 },
    { piece: AREA, origin: 28, hits: [19, 20, 21, 27, 28, 29, 35, 36, 37], wave: 1 },
    { piece: COLUMN, origin: 29, hits: [5, 13, 21, 29, 37, 45, 53, 61], wave: 1 },
    { piece: DRAGON, origin: 45, hits: game.board.flatMap((piece, index) => piece === 0 ? [index] : []), wave: 2 },
  ]);
  assert.deepEqual(new Set(cleared), new Set(effects.flatMap(effect => effect.hits)));
});

// 交换祝福按交换后的棋盘消色；双头像在同一波清全盘，范围里的其他道具只追加一波。
test('祝福回放区分同色命中、双头像清盘和随后的连锁', () => {
  const selected = fixture({ 0: DRAGON });
  const hits = selected.board.flatMap((piece, index) => index > 1 && piece === 1 ? [index] : []);
  assert.deepEqual(playMove(selected, 0, 1, sequence()).rounds[0].effects,
    [{ piece: DRAGON, origin: 1, hits: [0, ...hits], wave: 0 }]);
  const doubled = fixture({ 0: DRAGON, 1: DRAGON, 30: COLUMN });
  const all = doubled.board.map((_, index) => index);
  const { cleared, effects } = playMove(doubled, 0, 1, sequence()).rounds[0];
  assert.equal(cleared.length, SIZE * SIZE);
  assert.deepEqual(effects, [
    { piece: DRAGON, origin: 0, hits: all, wave: 0 },
    { piece: DRAGON, origin: 1, hits: all, wave: 0 },
    { piece: COLUMN, origin: 30, hits: [6, 14, 22, 30, 38, 46, 54, 62], wave: 1 },
  ]);
});

// 长局覆盖随机补充、连续下落及特殊棋子参与的下一步。
test('连续交换后始终可续玩，分数只按实际消除格数累计', () => {
  const random = sequence();
  let game = newGame(random);
  let cascades = 0;
  for (let turn = 0; turn < 500; turn++) {
    const pair = findMove(game.board);
    assert.ok(canSwap(game.board, ...pair));
    const previous = structuredClone(game);
    const result = playMove(game, ...pair, random);
    assert.deepEqual(game, previous);
    assert.ok(validGame(result.game));
    const gain = result.rounds.reduce((total, frame, index) => total + frame.cleared.length * Math.min(index + 1, 3) * 3, 0);
    assert.equal(result.game.score, game.score + gain);
    if (result.rounds.length > 1) cascades++;
    game = result.game;
  }
  assert.ok(cascades > 0);
});

// 六色存档只转换一次，升级、关窗与重新启动不会重置或重复结算进度。
test('旧档转换保留累计得分和道具，重启时棋局不变', async context => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dg-match3-upgrade-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const store = new Match3Store(directory);
  const board = Array.from({ length: 64 }, (_, index) => (Math.floor(index / 8) * 2 + index % 8) % 6);
  Object.assign(board, { 0: 11, 1: 12, 2: 22, 3: 24 });
  await writeFile(store.file, JSON.stringify({ version: 1, board, score: 1110 }));
  const { game } = await store.command('match3-open');
  assert.ok(validGame(game));
  assert.equal(game.score, 1110);
  assert.equal(game.level, 3);
  assert.equal(game.points, 44);
  assert.deepEqual(game.board.slice(0, 4), [ROW, COLUMN, AREA, DRAGON]);
  assert.deepEqual(JSON.parse(await readFile(store.file, 'utf8')), game);
  assert.deepEqual(await new Match3Store(directory).command('match3-open'), { game });
});

// 已有四色存档在难度升级时保持同一棋盘与累计得分，并换算当前关卡的完成比例。
test('第二版存档升级保留关数、总分、棋盘与相同比例的本关进度', async context => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dg-match3-level-upgrade-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const store = new Match3Store(directory);
  const board = fixture({ 0: DRAGON, 1: ROW }).board;
  await writeFile(store.file, JSON.stringify({ version: 2, board, score: 12530 }));
  const { game } = await store.command('match3-open');
  assert.deepEqual(game.board, board);
  assert.equal(game.score, 12530);
  assert.deepEqual(levelProgress(game), { level: 13, completed: 12, points: 122, target: 6100 });
  assert.deepEqual(await new Match3Store(directory).command('match3-open'), { game });
});

// 队列顺序与磁盘恢复用真实临时目录验证，不访问应用及账号数据。
test('坏档保留副本，连消与重开并发时新局不会被覆盖', async context => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'dg-match3-'));
  context.after(() => rm(directory, { recursive: true, force: true }));
  const store = new Match3Store(directory);
  await writeFile(store.file, '{');
  const { game } = await store.command('match3-open');
  assert.ok(validGame(game));
  assert.ok((await readdir(directory)).some(name => name.startsWith('match3.json.recovered-')));
  const [first, second] = findMove(game.board);
  const move = store.command('match3-move', { first, second });
  const restart = store.command('match3-restart');
  const reopen = store.command('match3-open');
  await store.pending;
  const played = (await move).game;
  assert.ok(played.score > 0);
  assert.equal((await restart).game.score, played.score);
  assert.equal((await restart).game.level, played.level);
  assert.equal((await restart).game.points, 0);
  assert.deepEqual(await restart, await reopen);
  assert.deepEqual((await restart).game, JSON.parse(await readFile(store.file, 'utf8')));
  assert.deepEqual(await new Match3Store(directory).command('match3-open'), await restart);
});
