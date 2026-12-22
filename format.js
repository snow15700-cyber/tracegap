export const n = (x) => Number(x ?? 0).toLocaleString('en-US');
export const pct = (x) => `${(Math.round(x * 1000) / 10).toFixed(1)}%`;
export const CLASS_LABEL = {
  precise: 'Precise',
  precision_loss: 'Precision loss (rejoined)',
  commingled: 'Commingling suspected',
  broken: 'Broken link',
};
