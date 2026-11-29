/**
 * The site-only overrides a specimen rail needs, shared by `/components` and
 * `/icons`. A specimen rail sits in the page, not beside it, so it drops the
 * rail's sticky full-height frame for a fixed height. Each height is written
 * out in full so Tailwind finds the class in source; a caller picks one by
 * name rather than building a class string.
 */
const SPECIMEN_RAIL_CLASS = {
  /** Five destinations: the generic rail on `/components`. */
  short: "static! h-[30rem]!",
  /** Thirteen destinations: the Digital Library's system admin on `/icons`. */
  tall: "static! h-[56rem]!",
} as const;

export type SpecimenRailHeight = keyof typeof SPECIMEN_RAIL_CLASS;

export function specimenRailClass(height: SpecimenRailHeight): string {
  return SPECIMEN_RAIL_CLASS[height];
}

/** The brand mark a specimen rail shows in place of a logo: one letter in a paper/12 disc. */
export function SpecimenMark({ letter }: { letter: string }) {
  return (
    <span className="grid size-7 place-items-center rounded-full bg-paper/12 font-mono text-xs font-semibold text-paper">
      {letter}
    </span>
  );
}
