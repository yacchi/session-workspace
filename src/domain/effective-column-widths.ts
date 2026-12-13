import {
  EFFECTIVE_COLUMNS,
  type EffectiveColumn,
} from "./effective-configuration";

export type EffectiveColumnWidths = {
  readonly [column in EffectiveColumn]?: number;
};

export const MIN_EFFECTIVE_COLUMN_WIDTH_PX = 48;
export const EFFECTIVE_COLUMN_WIDTH_STEP_PX = 16;

const isStoredWidth = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

export const clampEffectiveColumnWidth = (px: number): number =>
  Math.max(MIN_EFFECTIVE_COLUMN_WIDTH_PX, Math.round(px));

export const parseEffectiveColumnWidths = (
  value: unknown,
): EffectiveColumnWidths => {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return {};
  const record = value as Record<string, unknown>;
  if (!Object.values(record).every(isStoredWidth)) return {};
  const widths: { [column in EffectiveColumn]?: number } = {};
  for (const column of EFFECTIVE_COLUMNS) {
    const width = record[column];
    if (isStoredWidth(width)) widths[column] = clampEffectiveColumnWidth(width);
  }
  return widths;
};

export const withEffectiveColumnWidth = (
  widths: EffectiveColumnWidths,
  column: EffectiveColumn,
  px: number,
): EffectiveColumnWidths => ({
  ...widths,
  [column]: clampEffectiveColumnWidth(px),
});

export const withoutEffectiveColumnWidth = (
  widths: EffectiveColumnWidths,
  column: EffectiveColumn,
): EffectiveColumnWidths => {
  const next: { [column in EffectiveColumn]?: number } = { ...widths };
  delete next[column];
  return next;
};
