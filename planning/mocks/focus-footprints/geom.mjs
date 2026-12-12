// 焦点とぼけの数値を、src/core/focus.js の式（blurForDepth）と同じ式で出す（ゲームのコードは読むだけ・import はしない）。
// blur = min(12, max(0, strength × |1/depth − 1/focus|))
const blur = (depth, focus, strength) => Math.min(12, Math.max(0, strength * Math.abs(1 / depth - 1 / focus)));
const rows = [];
for (const strength of [5, 16]) {
  for (const depth of [1.5, 2.8, 4, 6]) {
    rows.push({
      strength, depth,
      'focus 8m': blur(depth, 8, strength).toFixed(2),
      'focus 3m': blur(depth, 3, strength).toFixed(2),
      'focus 1.5m': blur(depth, 1.5, strength).toFixed(2),
      '差(8m-1.5m)': (blur(depth, 8, strength) - blur(depth, 1.5, strength)).toFixed(2),
    });
  }
}
console.table(rows);
