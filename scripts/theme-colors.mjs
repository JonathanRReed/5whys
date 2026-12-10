/** Convert the stylesheet's background tokens to browser chrome colors. */
export function themeColors(css) {
  return {
    night: backgroundColor(css.match(/:root\s*\{([^}]+)\}/)?.[1]),
    dawn: backgroundColor(css.match(/:root\[data-theme=["']dawn["']\]\s*\{([^}]+)\}/)?.[1]),
  };
}

function backgroundColor(rules) {
  const triplet = rules?.match(/--background:\s*([\d.]+)\s+([\d.]+)%\s+([\d.]+)%/);
  if (!triplet) throw new Error('Theme background token is missing.');
  const hue = Number(triplet[1]) / 30;
  const saturation = Number(triplet[2]) / 100;
  const lightness = Number(triplet[3]) / 100;
  const amplitude = saturation * Math.min(lightness, 1 - lightness);
  const channel = (n) => {
    const k = (n + hue) % 12;
    return Math.round(255 * (lightness - amplitude * Math.max(-1, Math.min(k - 3, 9 - k, 1))))
      .toString(16)
      .padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}
