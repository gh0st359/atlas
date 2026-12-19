# I broke gravity

[Watch the 36-second Atlas film](gravity.mp4) · [Download Orbit Lab](https://github.com/gh0st359/atlas/raw/refs/heads/main/docs/launch/gravity/Orbit.html) · [Get Atlas](../../../README.md#install)

Three equal masses can trace a figure eight under Newtonian gravity. In our first simulation, that pattern falls apart. Can you keep it together for 1,000 orbits?

## Break the orbit

Download [Orbit.html](Orbit.html) and open it in a browser. Everything runs locally. No account, packages or network connection needed.

- Pick **Euler** to see the original drift. Try **8×** to see it build up faster.
- Switch to **Yoshida** to start over with the repaired solver.
- Choose **Test 1,000 orbits** to measure the largest relative energy error across 2,048,000 steps. Try both solvers.
- Press **Break the orbit** to raise the current velocities by 65%. This deliberately adds kinetic energy to the system. **Restore orbit** brings back the original conditions.

The star colors, sizes and trails are artistic. The positions come from a planar, three-point-mass model. The moving camera in Orbit Lab zooms out as the bodies separate. The side-by-side shot in the film labels the wider scale used for the Euler view.

## What changed

The [initial state and solvers](gravity.mjs) use units where each mass and the gravitational constant equal one. The initial positions are collinear. We tuned the initial velocities and reference period for the figure-eight choreography. The faulty version called `euler(y, h)` in `step`. Forward Euler updates position and velocity from the start of each step. On this trajectory, the numerical energy increases and the bodies eventually scatter.

We replaced that update with a fourth-order, time-reversible Yoshida composition. It alternates position drifts with velocity kicks. Each integration step now evaluates gravity three times instead of once. Both solvers use the same time step and the same starting state.

| Measurement | Forward Euler | Fourth-order Yoshida |
| --- | ---: | ---: |
| Steps per reference period | 2,048 | 2,048 |
| Reference periods | 1,000 | 1,000 |
| Force evaluations per step | 1 | 3 |
| Peak relative energy error | 1.16212073 | 1.77402865 × 10⁻¹⁰ |

The film's **6.55 billion×** is the ratio of those two peak errors for this particular run. We measured the largest absolute change in energy divided by the magnitude of the starting energy. The comparison holds the time step fixed. It makes no claim about runtime, general model performance or arbitrary initial conditions. Long trajectories can vary with floating-point behavior.

We also checked position at each period boundary, net momentum at those boundaries and reversibility over one period. The largest return distance in the repaired run was about 0.00000219 length units.

## Reproduce the result

With Node.js 22.19 or newer, run these commands from this folder. The code has no third-party runtime dependencies.

```sh
node compare.mjs
node --test gravity.test.mjs
node build.mjs
```

[compare.mjs](compare.mjs) runs both solvers through the [same audit](audit.mjs). The [tests](gravity.test.mjs) cover four separate properties. The build embeds the current solver in [the viewer](lab.html) and regenerates Orbit.html.

## How the film was made

We directed an Atlas Desktop 1.2.1 session through a local provider bridge. The demo started with a prepared project, a failing Euler integrator and an energy audit. The agent supplied the test and patch content through the bridge. Atlas wrote the tests, executed the commands, edited the solver, rebuilt the page and checked it in its browser. Three tests failed before the patch, and all four passed afterward. The isolated recording used Full access. Leave the default approval settings on for unfamiliar projects.

The film cuts down the session and combines desktop captures with typeset code, test summaries and animations rendered from the solver output. The opening follows two bodies during a close encounter and reverses briefly. The soundtrack uses their separation to control the pitch and volume of a synthesizer.

The experiment uses a known periodic three-body solution. For background, see Chenciner and Montgomery, [A remarkable periodic solution of the three-body problem in the case of equal masses](https://doi.org/10.2307/2661357), and Yoshida, [Construction of higher order symplectic integrators](https://doi.org/10.1016/0375-9601(90)90092-3).
