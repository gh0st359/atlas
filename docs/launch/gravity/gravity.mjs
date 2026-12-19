// Equal point masses. G = m = 1. The velocity is tuned for the figure eight.
export const period = 6.325913982926261;
export const resolution = 2048;
export const dt = period / resolution;

export function initial() {
  const u = 0.3471168881189274, v = 0.5327249453880365;
  return new Float64Array([1, 0, -1, 0, 0, 0, u, v, u, v, -2*u, -2*v]);
}

const force = new Float64Array(6);
export function acceleration(y) {
  force.fill(0);
  for (let i = 0; i < 6; i += 2) {
    for (let j = i + 2; j < 6; j += 2) {
      const x = y[j] - y[i], z = y[j+1] - y[i+1];
      const r2 = x*x + z*z;
      const f = 1 / (r2 * Math.sqrt(r2));
      force[i] += x*f; force[i+1] += z*f;
      force[j] -= x*f; force[j+1] -= z*f;
    }
  }
  return force;
}

export function energy(y) {
  let e = 0;
  for (let i = 0; i < 6; i += 2) {
    e += 0.5 * (y[i+6]**2 + y[i+7]**2);
    for (let j = i + 2; j < 6; j += 2) {
      e -= 1 / Math.sqrt((y[i]-y[j])**2 + (y[i+1]-y[j+1])**2);
    }
  }
  return e;
}

export function euler(y, h) {
  const a = acceleration(y);
  for (let i = 0; i < 6; i++) {
    y[i] += h * y[i+6];
    y[i+6] += h * a[i];
  }
}

function drift(y, h) {
  for (let i = 0; i < 6; i++) y[i] += h * y[i+6];
}

function kick(y, h) {
  const a = acceleration(y);
  for (let i = 0; i < 6; i++) y[i+6] += h * a[i];
}

// Fourth-order Yoshida composition. Fuse the adjacent half-drifts.
const w = 1 / (2 - Math.cbrt(2));
const u = 1 - 2*w;
export function step(y, h) {
  drift(y, w*h/2);
  kick(y, w*h);
  drift(y, (w + u)*h/2);
  kick(y, u*h);
  drift(y, (u + w)*h/2);
  kick(y, w*h);
  drift(y, w*h/2);
}
