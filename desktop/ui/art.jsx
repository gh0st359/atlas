import React, { memo, useLayoutEffect, useRef } from "react";

export const Logo = ({ size = 30 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 40 40"
    fill="currentColor"
    aria-hidden="true"
  >
    <path d="M1 35 18 5Q20 1.5 22 5L25.2 10.7 11.4 35Z" />
    <path d="M15.4 35 27.1 14.1 39 35H29L27.1 31.2 25 35Z" />
  </svg>
);

function mountain(x, z) {
  const peak = (at, width, height) =>
    height * Math.exp(-(((x - at) / width) ** 2));
  const back =
    peak(240, 47, 66) +
    peak(190, 42, 45) +
    peak(334, 67, 55) +
    peak(410, 50, 21) +
    peak(87, 55, 24);
  const middle =
    peak(157, 64, 53) +
    peak(375, 60, 63) +
    peak(283, 45, 21) +
    peak(464, 55, 28);
  const front = peak(272, 76, 44) + peak(87, 59, 34) + peak(447, 58, 40);
  const ridge = (v, at) => Math.exp(-(((v - at) / 0.23) ** 2));
  const h =
    back * ridge(z, 0.19) + middle * ridge(z, 0.5) + front * ridge(z, 0.81);
  return (
    94 +
    z * 56 -
    h *
      (1 + 0.031 * Math.sin(x / 8 + z * 6) + 0.025 * Math.sin(x / 4 - z * 3)) +
    3 * Math.sin(x / 36 + z * 10)
  );
}

// Precompute the height field and two components of a travelling wave.
// Each frame only needs one sine/cosine pair for the entire landscape.
const ridges = Array.from({ length: 66 }, (_, j) => {
  const z = j / 65;
  return Array.from({ length: 156 }, (_, i) => {
    const x = i * 3.6 + z * 34 - 17,
      y = mountain(x, z);
    const phase = x / 47 - z * 7;
    const amplitude = Math.max(0, 94 + z * 56 - y) * 0.066;
    return [x, y, amplitude * Math.cos(phase), amplitude * Math.sin(phase)];
  });
});
export const Terrain = memo(function Terrain({ theme, paused }) {
  const ref = useRef(),
    progress = useRef(0);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext("2d");
    const style = getComputedStyle(canvas);
    const stroke = style.color,
      fill = style.getPropertyValue("--bg");
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let frame,
      last = 0,
      phase = progress.current;
    function paint() {
      const scale = Math.min(canvas.width / 560, canvas.height / 162);
      if (!scale) return;
      ctx.resetTransform();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.translate(
        (canvas.width - 560 * scale) / 2,
        (canvas.height - 162 * scale) / 2,
      );
      ctx.scale(scale, scale);
      ctx.fillStyle = ctx.strokeStyle = stroke;
      ctx.globalAlpha = 0.35;
      ctx.beginPath();
      for (let x = 5; x < 560; x += 13)
        for (let y = 31; y < 150; y += 13) {
          ctx.moveTo(x + 0.68, y);
          ctx.arc(x, y, 0.68, 0, Math.PI * 2);
        }
      ctx.fill();
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (const [x, y] of [
        [78, 65],
        [155, 28],
        [322, 15],
        [464, 44],
        [412, 22],
      ]) {
        ctx.moveTo(x - 3.5, y);
        ctx.lineTo(x + 3.5, y);
        ctx.moveTo(x, y - 3.5);
        ctx.lineTo(x, y + 3.5);
      }
      ctx.stroke();
      const sin = Math.sin(phase),
        cos = Math.cos(phase);
      ctx.fillStyle = fill;
      ctx.lineWidth = 0.85;
      ridges.forEach((row, i) => {
        ctx.beginPath();
        for (const [x, y, a, b] of row) ctx.lineTo(x, y + a * sin + b * cos);
        ctx.lineTo(580, 165);
        ctx.lineTo(-20, 165);
        ctx.globalAlpha = 1;
        ctx.fill();
        ctx.globalAlpha = 0.48 + 0.42 * Math.sin(i * 0.15) ** 2;
        ctx.stroke();
      });
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "destination-in";
      const fade = ctx.createLinearGradient(0, 0, 560, 0);
      const floor = ctx.createLinearGradient(0, 0, 0, 162);
      for (const [x, c] of [
        [0, "transparent"],
        [0.23, "black"],
        [0.77, "black"],
        [1, "transparent"],
      ])
        fade.addColorStop(x, c);
      floor.addColorStop(0.4, "black");
      floor.addColorStop(0.96, "transparent");
      for (const mask of [fade, floor]) {
        ctx.fillStyle = mask;
        ctx.fillRect(-25, 0, 610, 166);
      }
      ctx.globalCompositeOperation = "source-over";
    }
    function tick(t) {
      if (t - last >= 1000 / 30 - 1) {
        phase += Math.min(t - last, 80) * 0.00058;
        last = t;
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      const ratio = Math.min(2, window.devicePixelRatio);
      canvas.width = Math.round(canvas.clientWidth * ratio);
      canvas.height = Math.round(canvas.clientHeight * ratio);
      paint();
      if (
        !paused &&
        !document.hidden &&
        !reduced.matches &&
        canvas.width &&
        canvas.height
      )
        frame = requestAnimationFrame(tick);
    }
    const resize = new ResizeObserver(sync);
    resize.observe(canvas);
    reduced.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    sync();
    return () => {
      progress.current = phase;
      cancelAnimationFrame(frame);
      resize.disconnect();
      reduced.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [theme, paused]);
  return <canvas ref={ref} className="terrain" aria-hidden="true" />;
});
