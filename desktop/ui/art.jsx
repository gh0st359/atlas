import React, { memo } from "react";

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
function point(i, j) {
  const z = j / 65,
    x = i * 3.6 + z * 34 - 17;
  return x.toFixed(1) + "," + mountain(x, z).toFixed(1);
}
const paths = Array.from(
  { length: 66 },
  (_, j) => "M" + Array.from({ length: 156 }, (_, i) => point(i, j)).join(" L"),
);
export const Terrain = memo(function Terrain() {
  return (
    <svg
      className="terrain"
      viewBox="0 0 560 162"
      fill="none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="fade">
          <stop stopColor="white" stopOpacity="0" />
          <stop offset=".23" stopColor="white" />
          <stop offset=".77" stopColor="white" />
          <stop offset="1" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="floor" x2="0" y2="1">
          <stop offset=".4" stopColor="white" />
          <stop offset=".96" stopColor="white" stopOpacity="0" />
        </linearGradient>
        <mask id="a">
          <rect width="560" height="162" fill="url(#fade)" />
        </mask>
        <mask id="b">
          <rect width="560" height="162" fill="url(#floor)" />
        </mask>
        <pattern id="dots" width="13" height="13" patternUnits="userSpaceOnUse">
          <circle cx="5" cy="5" r=".68" fill="currentColor" opacity=".35" />
        </pattern>
      </defs>
      <g mask="url(#a)">
        <g mask="url(#b)">
          <rect x="0" y="20" width="560" height="140" fill="url(#dots)" />
          {[
            [78, 65],
            [155, 28],
            [322, 15],
            [464, 44],
            [412, 22],
          ].map(([x, y]) => (
            <path
              key={x}
              d={"M" + (x - 3.5) + " " + y + "h7m-3.5 -3.5v7"}
              stroke="currentColor"
              opacity=".65"
            />
          ))}
          {paths.map((d, i) => (
            <path
              key={i}
              d={d + " V165H-20Z"}
              stroke="currentColor"
              strokeWidth=".85"
              strokeOpacity={0.48 + 0.42 * Math.sin(i * 0.15) ** 2}
              fill="var(--bg)"
            />
          ))}
        </g>
      </g>
    </svg>
  );
});
