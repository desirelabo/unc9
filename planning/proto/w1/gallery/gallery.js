import { personOf, PAPER } from './common.js';
import { baseFigure } from './base.js';
import { inkFigure } from './ink.js';
import { cloudFigure } from './cloud.js';

const METHODS = [
  {
    id: 'base',
    name: '現行：粘土（SDF ＋ ドームの陰影）',
    note: '基準。滑らかな陰影だけで細部がない。',
    make: (size, cls) => baseFigure(size, cls),
  },
  {
    id: 'ink',
    name: '本命：版画の網点 ＋ 織物柄 ＋ 布の折れ',
    note: '45° の網点の大きさで明暗、ストライプ／ヘリンボーン／チェックの柄、裾の扇状の折れ、膝のじわ。',
    make: (size, cls, p) => inkFigure(size, cls, p),
  },
  {
    id: 'cloud',
    name: 'ワイルドカード：点の雲（合焦で収束・ぼけでボケ玉）',
    note: '同じ明るさの地図から、暗いほど密に点を撒く。ぼけは点が円盤に広がる。',
    make: (size, cls, p) => cloudFigure(size, cls, p),
  },
];
const CLASSES = [0, 1, 2, 3, 4, 5];
const BLURS = [0, 1.5, 3, 5, 8];

function laplacianEnergy(canvas, box) {
  const ctx = canvas.getContext('2d');
  const { data, width } = ctx.getImageData(box.x, box.y, box.w, box.h);
  let sum = 0;
  let n = 0;
  for (let j = 1; j < box.h - 1; j++) {
    for (let i = 1; i < box.w - 1; i++) {
      const k = (j * width + i) * 4;
      const l = data[k] * 4 - data[k - 4] - data[k + 4] - data[k - width * 4] - data[k + width * 4];
      sum += Math.abs(l);
      n++;
    }
  }
  return sum / n;
}

function metric(make) {
  const size = 250;
  const t0 = performance.now();
  const fig = make(size, 2, personOf(3));
  const ms = performance.now() - t0;
  const c = document.createElement('canvas');
  c.width = 260;
  c.height = 340;
  const energy = (blur) => {
    const ctx = c.getContext('2d');
    ctx.fillStyle = `rgb(${PAPER},${PAPER},${PAPER})`;
    ctx.fillRect(0, 0, c.width, c.height);
    fig.draw(ctx, 130, 310, blur);
    return laplacianEnergy(c, { x: 0, y: 0, w: 260, h: 340 });
  };
  const sharp = energy(0);
  const soft = energy(4);
  return { ms, ratio: sharp / Math.max(soft, 1e-6), sharp, count: fig.count };
}

function section(root, mt) {
  const m = mt.make;
  const stat = metric(m);
  const h2 = document.createElement('h2');
  h2.textContent = mt.name;
  const p = document.createElement('p');
  p.textContent = mt.note;
  const s = document.createElement('p');
  s.className = 'stat';
  s.textContent = `1 人の生成 ${stat.ms.toFixed(0)}ms ／ 合焦とぼけ（4px）の細部比 ${stat.ratio.toFixed(1)} 倍${stat.count ? ` ／ 点 ${stat.count}` : ''}`;
  root.append(h2, p, s);

  const W = 1260;
  const canvas = document.createElement('canvas');
  const H = 1010;
  canvas.width = W;
  canvas.height = H;
  root.append(canvas);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = `rgb(${PAPER},${PAPER},${PAPER})`;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#555';
  ctx.font = '12px system-ui';

  // 1 段目：合焦の 5 人（体型・柄が違う）
  const big = 250;
  [0, 1, 2, 3, 4].forEach((k, i) => {
    const fig = m(big, CLASSES[k], personOf(i + 1));
    fig.draw(ctx, 130 + i * 250, 300, 0);
  });
  ctx.fillText('合焦', 8, 16);

  // 2 段目：同じ人のぼけの段階
  const one = m(big, 2, personOf(3));
  BLURS.forEach((b, i) => {
    one.draw(ctx, 130 + i * 250, 620, b);
    ctx.fillText(`ぼけ ${b}px`, 8 + i * 250, 336);
  });

  // 3 段目：小さい人（遠く）
  [110, 80, 60, 44].forEach((sz, i) => {
    const f = m(sz, 2 + (i % 2), personOf(i + 2));
    f.draw(ctx, 60 + i * 100, 800, 0);
    f.draw(ctx, 520 + i * 100, 800, 1.6);
  });
  ctx.fillText('小さい人（左：合焦／右：ぼけ 1.6px）', 8, 660);

  // 4 段目：群衆（合焦と弱いぼけ）
  const crowd = [];
  for (let i = 0; i < 9; i++)
    crowd.push({ cls: i % 6, p: personOf(20 + i), x: 40 + ((i * 67) % 520), depth: (i * 37) % 70 });
  crowd.sort((a, b) => a.depth - b.depth);
  [0, 1].forEach((side) => {
    for (const c of crowd) {
      const sz = 120 + c.depth * 0.7;
      m(sz, c.cls, c.p).draw(ctx, c.x + side * 620 + 30, 1000 - c.depth * 0.4, side === 0 ? 0 : 2.4);
    }
  });
  ctx.fillText('群衆：合焦（左）／弱いぼけ（右）', 8, 850);
}

const root = document.getElementById('root');
for (const mt of METHODS) section(root, mt);
window.done = true;
