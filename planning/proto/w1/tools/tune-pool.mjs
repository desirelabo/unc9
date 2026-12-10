// 自動調整の評価を worker_threads に配る。候補は順に worker へ渡し、結果は入力と同じ順に返す。
// size が 1 のときは worker を作らず、このスレッドで評価する（結果は同じ）。
import { Worker } from 'node:worker_threads';
import { evaluate } from './tune-lib.mjs';

const WORKER_FILE = new URL('./tune-worker.mjs', import.meta.url);

/** worker に1件送り、返事（{ id, result } または { id, error }）を待つ */
function ask(worker, id, tunables, config) {
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      worker.off('message', onMessage);
      worker.off('error', onError);
    };
    const onMessage = (reply) => {
      cleanup();
      if (reply.error) reject(new Error(reply.error));
      else resolve(reply.result);
    };
    const onError = (err) => {
      cleanup();
      reject(err);
    };
    worker.on('message', onMessage);
    worker.on('error', onError);
    worker.postMessage({ id, tunables, config });
  });
}

/** 1スレッドで評価する（worker を作らない） */
function evalInline(list, config) {
  return Promise.resolve(list.map((t) => evaluate(t, config)));
}

/**
 * size 個の worker を作る。evalMany(list, config) は候補を空いた worker から順に渡し、
 * 結果を入力と同じ順に並べて Promise で返す。close() で worker をすべて止める。
 * live() は動いている worker の数（close の後は 0）。
 * @param {number} size
 */
export function createPool(size) {
  if (size <= 1) return { evalMany: evalInline, close: async () => {}, live: () => 0 };
  let live = 0;
  const workers = Array.from({ length: size }, () => {
    const worker = new Worker(WORKER_FILE);
    live++;
    worker.once('exit', () => {
      live--;
    });
    return worker;
  });
  const evalMany = async (list, config) => {
    const out = new Array(list.length);
    let next = 0;
    const lane = async (worker) => {
      while (next < list.length) {
        const i = next++;
        out[i] = await ask(worker, i, list[i], config);
      }
    };
    await Promise.all(workers.map(lane));
    return out;
  };
  const close = async () => {
    await Promise.all(workers.map((w) => w.terminate()));
  };
  return { evalMany, close, live: () => live };
}
