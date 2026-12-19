import { initial, resolution, dt, step, euler, energy } from './gravity.mjs';
export function run(move, periods = 1000) {
  const start = initial(), y = initial(), E0 = energy(y);
  let error = 0, worst = 0, cross = 0, momentum = 0;
  const curve = [];
  for (let i = 1; i <= resolution * periods; i++) {
    move(y, dt);
    const delta = Math.abs((energy(y) - E0) / E0);
    if (!Number.isFinite(delta)) throw Error('Nonfinite state');
    error = Math.max(error, delta);
    if (delta > 1e-9 && !cross) cross = i;
    if (i % 16 === 0 && i <= 16 * resolution) curve.push(delta);
    if (i % resolution === 0) {
      for (let j = 0; j < 6; j += 2)
        worst = Math.max(worst, Math.hypot(y[j]-start[j], y[j+1]-start[j+1]));
      momentum = Math.max(momentum, Math.hypot(y[6]+y[8]+y[10], y[7]+y[9]+y[11]));
    }
  }
  return {error, worst, cross, momentum, curve};
}
if (import.meta.main || process.argv[1]?.endsWith('audit.mjs')) {
  const report = run(step);
  console.log('Steps                 2,048,000');
  console.log('Peak relative error  ', report.error.toExponential(4));
  console.log('Max return distance  ', report.worst.toExponential(4));
  console.log('Momentum residual    ', report.momentum.toExponential(4));
  if (report.cross) {
    console.log('FAIL   Energy tolerance exceeded at step', report.cross);
    process.exitCode = 1;
  } else console.log('PASS   1,000 periods within tolerance');
}
