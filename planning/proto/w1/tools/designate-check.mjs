// 指名モードの検証（模擬プレイヤー）。同じシード・同じ調整値で、従来ルール（見抜きの累計が満ちたら即クリア）と
// 指名ルール（残り designateSeconds 秒から指名して、時間 0 で判定）のクリア率を比べる。
//   node tools/designate-check.mjs [seed 数=40] [focusRate=0.5]
// 環境変数 STEP_LIMIT・ITEM_GOAL・CROWD_COUNT・DESIGNATE_SECONDS で、既定の調整値を上書きできる（未指定なら既定のまま）。
// 指名の方針：手がかり（clue）が noticeRatio × clueSeconds に達していたら犯人を指名（気づいた）。
// 達していなければ、見えている人から当てずっぽうに指名する。
import { DEFAULT_TUNABLES } from '../src/core/constants.js';
import { startRound } from '../src/core/rules.js';
import { update } from '../src/core/update.js';
import { DEFAULT_BOT, createBrain, reactFrame } from './tune-bot.mjs';
import { createRng } from '../src/core/state.js';
import { readFileSync } from 'node:fs';
import { viewOf } from './tune-vis.mjs';

const tg = JSON.parse(readFileSync(new URL('./tune-targets.json', import.meta.url), 'utf8'));
const N = Number(process.argv[2] ?? 40);
const focusRate = Number(process.argv[3] ?? 0.5);
const DT = 1 / 30;
const bot = { ...DEFAULT_BOT, ...tg.bot, focusRate };

/** 指名する人の id。気づいていれば犯人、そうでなければ見えている人から当てずっぽう（いなければ -1） */
function choose(s, noticed, rnd) {
  const culprit = s.people.find((p) => p.kind === 'culprit');
  const seen = [...viewOf(s).seen];
  if (noticed) return culprit.id;
  return seen.length ? seen[Math.floor(rnd() * seen.length)] : -1;
}

/** @param {number} seed @param {import('../src/core/types.js').Tunables} t @param {number} noticeRatio */
function play(seed, t, noticeRatio) {
  let s = startRound(seed, t);
  const brain = createBrain(seed, t.itemSpin);
  const rnd = createRng(seed ^ 0x51ed);
  let noticed = false;
  let spottedAt = null;
  while (s.phase === 'playing' && s.time < t.roundSeconds + 1) {
    const actions = reactFrame(s, 'dodger', bot, brain);
    noticed = noticed || s.player.clue >= t.clueSeconds * noticeRatio;
    if (spottedAt === null && s.player.clue >= t.clueSeconds) spottedAt = s.time;
    if (t.designateSeconds > 0 && s.time >= t.roundSeconds - t.designateSeconds && s.player.pick < 0) {
      s = { ...s, player: { ...s.player, pick: choose(s, noticed, rnd) } };
    }
    s = update(s, actions, DT, t);
  }
  return { caught: s.score.caught === true, reason: s.score.reason, noticed, spottedAt, clue: s.player.clue };
}

/** @param {string} name @param {import('../src/core/types.js').Tunables} t @param {number} ratio */
function run(name, t, ratio) {
  const rs = Array.from({ length: N }, (_, i) => play(i + 1, t, ratio));
  const n = (f) => rs.filter(f).length;
  const spot = rs.filter((r) => r.spottedAt !== null).map((r) => r.spottedAt);
  console.log(
    `${name.padEnd(30)} クリア ${n((r) => r.caught)}/${N}  踏みすぎ ${n((r) => r.reason === 'stepped')}  気づいた ${n((r) => r.noticed)}` +
      `  満了時刻の中央値 ${spot.length ? spot.sort((a, b) => a - b)[Math.floor(spot.length / 2)].toFixed(0) + 's' : '-'}`,
  );
}

const base = { ...DEFAULT_TUNABLES };
for (const [env, key] of [
  ['STEP_LIMIT', 'stepLimit'],
  ['ITEM_GOAL', 'itemGoal'],
  ['CROWD_COUNT', 'crowdCount'],
  ['DESIGNATE_SECONDS', 'designateSeconds'],
]) {
  if (process.env[env] !== undefined) base[key] = Number(process.env[env]);
}
console.log(`stepLimit ${base.stepLimit}・itemGoal ${base.itemGoal}・crowdCount ${base.crowdCount}`);
console.log(`シード ${N} 件・focusRate ${focusRate}・roundSeconds ${base.roundSeconds}`);
run('従来（見抜き満了で即クリア）', { ...base, designateSeconds: 0 }, 1);
run('指名・気づき 25% で当てる', base, 0.25);
run('指名・気づき 50% で当てる', base, 0.5);
run('指名・気づき 100% で当てる', base, 1);
run('指名・何も気づかず当てずっぽう', base, 9);
