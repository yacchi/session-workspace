export interface Rgb {
  red: number;
  green: number;
  blue: number;
}

export const DARK_INK = "#16191f";
export const LIGHT_INK = "#ffffff";

export const parseHexColor = (value: string): Rgb | null => {
  if (!/^#[0-9a-f]{6}$/i.test(value)) return null;
  return {
    red: parseInt(value.slice(1, 3), 16),
    green: parseInt(value.slice(3, 5), 16),
    blue: parseInt(value.slice(5, 7), 16),
  };
};

const channel = (value: number): number => {
  const v = value / 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};

export const relativeLuminance = (color: string): number | null => {
  const rgb = parseHexColor(color);
  return rgb === null
    ? null
    : 0.2126 * channel(rgb.red) +
        0.7152 * channel(rgb.green) +
        0.0722 * channel(rgb.blue);
};

export const contrastRatio = (left: string, right: string): number => {
  const a = relativeLuminance(left);
  const b = relativeLuminance(right);
  if (a === null || b === null) return 1;
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

const clamped = (value: number): number =>
  Math.max(0, Math.min(255, Math.round(value)));

const hex = (value: number): string =>
  clamped(value).toString(16).padStart(2, "0");

export const mixColors = (
  color: string,
  base: string,
  ratio: number,
): string | null => {
  const front = parseHexColor(color);
  const back = parseHexColor(base);
  if (!front || !back) return null;
  const blend = (a: number, b: number): string =>
    hex(a * ratio + b * (1 - ratio));
  return `#${blend(front.red, back.red)}${blend(front.green, back.green)}${blend(
    front.blue,
    back.blue,
  )}`;
};

export const readableForeground = (
  background: string,
  inks: readonly [string, string] = [LIGHT_INK, DARK_INK],
): string =>
  contrastRatio(background, inks[0]) >= contrastRatio(background, inks[1])
    ? inks[0]
    : inks[1];
