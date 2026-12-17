import {
  iniSectionBlocks,
  sameIniSection,
  scanIniLines,
  type IniLine,
} from "./ini-lines";
import { appendIniSections } from "./ini-text-edit";

export interface KeptLinkedSections {
  text: string;
  kept: number;
}

const blockLine = (line: string, index: number): string => {
  const withoutCr = line.endsWith("\r") ? line.slice(0, -1) : line;
  return index === 0 ? withoutCr.replace(/^\uFEFF/, "") : withoutCr;
};

export const keepLinkedSections = (
  before: string,
  after: string,
  isLinked: (section: NonNullable<IniLine["section"]>) => boolean,
): KeptLinkedSections => {
  const candidates = iniSectionBlocks(scanIniLines(before)).filter((block) =>
    isLinked(block.section),
  );
  if (candidates.length === 0) return { text: after, kept: 0 };

  const afterBlocks = iniSectionBlocks(scanIniLines(after));
  const missing = candidates.filter(
    (candidate) =>
      !afterBlocks.some((block) =>
        sameIniSection(block.section, candidate.section),
      ),
  );
  if (missing.length === 0) return { text: after, kept: 0 };

  const raw = before.split("\n");
  const keptText =
    missing
      .map((block) =>
        raw
          .slice(block.header, block.end + 1)
          .map((line, offset) => blockLine(line, block.header + offset))
          .join("\n"),
      )
      .join("\n\n") + "\n";

  return {
    text: appendIniSections(after, keptText),
    kept: missing.length,
  };
};
