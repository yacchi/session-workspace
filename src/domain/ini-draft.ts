const withUnixLines = (text: string): string => text.replace(/\r\n/g, "\n");

export const draftWithAddedSection = (
  draft: string,
  stored: string,
  written: string,
): string => {
  const before = withUnixLines(stored).trimEnd();
  const after = withUnixLines(written);
  if (!after.startsWith(before)) return draft;
  const section = after.slice(before.length).trim();
  const header = section.split("\n", 1)[0];
  if (!header.startsWith("[")) return draft;
  if (draft.split("\n").some((line) => line.trim() === header)) return draft;
  const kept = draft.trimEnd();
  return kept === "" ? `${section}\n` : `${kept}\n\n${section}\n`;
};
