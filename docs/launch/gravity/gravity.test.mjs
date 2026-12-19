import test from 'node:test';
import assert from 'node:assert/strict';
import { initial, dt, step, resolution } from './gravity.mjs';
import { run } from './audit.mjs';

const report = run(step, 1000);
test('Energy stays within one part per billion', () => {
  assert.ok(report.error < 1e-9, 'Peak relative energy error ' + report.error);
});
test('All three bodies return within 0.00001 length units', () => {
  assert.ok(report.worst < 1e-5);
});
test('Net momentum stays below 1e-10 at period boundaries', () => {
  assert.ok(report.momentum < 1e-10);
});
test('One period forward and backward restores the state', () => {
  const input = initial(), output = initial();
  for (const h of [dt, -dt]) {
    for (let i = 0; i < resolution; ++i) step(output, h);
  }
  for (let i = 0; i < 12; ++i) assert.ok(Math.abs(output[i] - input[i]) < 1e-9);
});
