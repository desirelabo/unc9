// 自動調整の worker（worker_threads）。tune-pool.mjs から1候補ずつ受け取り、評価して返す。
import { parentPort } from 'node:worker_threads';
import { evaluate } from './tune-lib.mjs';

parentPort.on('message', ({ id, tunables, config }) => {
  try {
    parentPort.postMessage({ id, result: evaluate(tunables, config) });
  } catch (err) {
    parentPort.postMessage({ id, error: String(err?.stack ?? err) });
  }
});
