// Run both solvers with the same initial conditions, interval and step size.
import assert from 'node:assert/strict';
import { euler, step, dt, resolution } from './gravity.mjs';
import { run } from './audit.mjs';

const periods = 1000;
const before = run(euler, periods);
const after = run(step, periods);
const factor = before.error / after.error;
console.log('Time step', dt);
console.log('Steps per method', periods * resolution);
console.log('Euler peak relative energy error', before.error);
console.log('Yoshida peak relative energy error', after.error);
console.log('Error ratio', factor);
console.log('Largest return distance after repair', after.worst);
assert.ok(before.error > 1e-9, 'Euler should fail the energy test');
assert.ok(after.error < 1e-9, 'Yoshida should pass the energy test');
