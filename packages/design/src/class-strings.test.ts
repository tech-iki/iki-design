import { describe, expect, it } from "vitest";

import * as classes from "./ui-classes.js";

/**
 * What a class string cannot say about itself, held by test.
 *
 * Two utilities for one property, under one variant, are not an override: the
 * order of a `class` attribute means nothing, and the stylesheet's own order
 * decides. `menuTriggerClass` appended `px-1.5 py-0.5` to a string already
 * holding `px-2.5 py-1.5`, and the compact padding it asked for never applied;
 * the browser computed `6px 10px`. Reading the string gave no hint of that.
 *
 * A composite utility hides the same clash: `sr-only` and `not-sr-only` each
 * set `padding: 0` among their properties. The skip link held `sr-only px-3
 * py-2 … focus:not-sr-only`, and the focused link computed `padding: 0px` in
 * the built site, because `focus:not-sr-only` outranks `px-3`. So each is
 * counted here as setting every padding.
 */

/** The properties whose conflicts have changed what a control measures. */
const MEASURED_PROPERTIES: readonly (readonly [string, RegExp])[] = [
  ["padding", /^p-/],
  ["inline padding", /^px-/],
  ["block padding", /^py-/],
  ["font size", /^text-(xs|sm|base|lg|xl|[2-9]xl|\[\d+px\])$/],
  ["font weight", /^font-(normal|medium|semibold|bold)$/],
  ["minimum height", /^min-h-/],
  ["minimum width", /^min-w-/],
];

/** Utilities that set several properties at once, and which of the measured ones. */
const COMPOSITES: Readonly<Record<string, readonly string[]>> = {
  "sr-only": ["padding", "inline padding", "block padding"],
  "not-sr-only": ["padding", "inline padding", "block padding"],
};

/** The conflicts in a string: each is `property under variant: a, b`. */
function conflicts(classString: string): string[] {
  const seen = new Map<string, string[]>();
  for (const token of classString.split(/\s+/).filter(Boolean)) {
    const split = token.lastIndexOf(":");
    const variant = token.slice(0, split + 1);
    const utility = token.slice(split + 1);
    for (const [property, pattern] of MEASURED_PROPERTIES) {
      if (!pattern.test(utility) && !COMPOSITES[utility]?.includes(property)) continue;
      const key = `${property} under "${variant}"`;
      seen.set(key, [...(seen.get(key) ?? []), token]);
    }
  }
  return [...seen].filter(([, tokens]) => tokens.length > 1).map(([key, tokens]) => `${key}: ${tokens.join(", ")}`);
}

const STRINGS = Object.entries(classes).filter(
  (entry): entry is [string, string] => typeof entry[1] === "string",
);

describe("no class string sets a measured property twice", () => {
  it("finds the strings it is meant to read", () => {
    expect(STRINGS.length).toBeGreaterThan(40);
  });

  it.each(STRINGS)("%s", (_name, classString) => {
    expect(conflicts(classString)).toEqual([]);
  });

  // The control: the bug this exists for, restated, has to be caught.
  it("catches a padding override appended to a string", () => {
    expect(conflicts("px-2.5 py-1.5 text-xs px-1.5 py-0.5 text-[11px]")).toEqual([
      'inline padding under "": px-2.5, px-1.5',
      'block padding under "": py-1.5, py-0.5',
      'font size under "": text-xs, text-[11px]',
    ]);
  });

  it("catches sr-only beside a padding, and not-sr-only beside a focused one", () => {
    expect(conflicts("sr-only px-3 py-2 focus:not-sr-only")).toEqual([
      'inline padding under "": sr-only, px-3',
      'block padding under "": sr-only, py-2',
    ]);
    expect(conflicts("sr-only focus:not-sr-only focus:px-3")).toEqual(['inline padding under "focus:": focus:not-sr-only, focus:px-3']);
    expect(conflicts("sr-only focus:px-3 focus:py-2")).toEqual([]);
  });

  it("does not count the same property under another variant", () => {
    expect(conflicts("min-h-11 md:min-h-0 text-sm hover:text-xs")).toEqual([]);
  });
});

describe("the Move to… trigger", () => {
  // `text-xs` carried a line height as well as a size. Replacing it with an
  // arbitrary size alone let the inherited 1.5 through, and the trigger grew.
  it("sets the line height `text-xs` was supplying", () => {
    expect(classes.menuTriggerClass.split(" ")).toContain("leading-4");
  });

  it("is otherwise the subtle button", () => {
    expect(classes.menuTriggerClass.replace(" text-[11px] leading-4 ", " text-xs ")).toBe(classes.subtleButtonClass);
  });
});

describe("a field's value is not its label", () => {
  // `Field` nests the control inside `labelClass`, whose `font-medium` would
  // otherwise be inherited: browsers computed typed text at 500.
  it.each(["fieldClass", "smallFieldClass", "invalidFieldClass"] as const)("%s sets its own weight", (name) => {
    expect(classes[name].split(" ")).toContain("font-normal");
  });

  it("the label keeps the weight the value gives up", () => {
    expect(classes.labelClass.split(" ")).toContain("font-medium");
  });
});

describe("a field's text is 16px below md so iOS does not zoom on focus (#38)", () => {
  it.each(["fieldClass", "smallFieldClass", "invalidFieldClass", "textareaClass", "smallTextareaClass", "fileFieldClass"] as const)(
    "%s",
    (name) => {
      const tokens = classes[name].split(" ");
      expect(tokens).toContain("text-base");
      expect(tokens).toContain("md:text-sm");
      expect(tokens).not.toContain("text-sm");
    },
  );
});

describe("a textarea has a minimum height of about four rows (#39)", () => {
  it.each(["textareaClass", "smallTextareaClass"] as const)("%s", (name) => {
    const tokens = classes[name].split(" ");
    expect(tokens).toContain("min-h-28");
    // Not alongside the touch floor's own minimum, which the guard above would read as a conflict.
    expect(tokens).not.toContain("min-h-11");
    expect(tokens).not.toContain("md:min-h-0");
  });

  it("is otherwise the field", () => {
    expect(classes.textareaClass.replace("min-h-28 ", `${classes.touchTarget} `)).toBe(classes.fieldClass);
    expect(classes.smallTextareaClass.replace("min-h-28 ", `${classes.touchTarget} `)).toBe(classes.smallFieldClass);
  });
});

describe("a file input is the field with the subtle button's button (#39)", () => {
  it("starts with fieldClass, so it has the 44px floor below md", () => {
    expect(classes.fileFieldClass.startsWith(`${classes.fieldClass} `)).toBe(true);
    expect(classes.fileFieldClass.split(" ")).toContain("min-h-11");
  });

  it("draws the browser's button with the subtle button's border, padding, size and hover", () => {
    const file = classes.fileFieldClass.split(" ");
    for (const token of classes.subtleButtonClass.split(" ")) {
      if (["min-h-11", "min-w-11", "md:min-h-0", "md:min-w-0"].includes(token) || token.startsWith("focus-visible:") || token.startsWith("disabled:") || token.includes("aria-disabled:")) continue;
      expect(file, token).toContain(token.startsWith("hover:") ? `hover:file:${token.slice(6)}` : `file:${token}`);
    }
  });
});

describe("a row chosen with a thumb has the touch floor below md", () => {
  it.each(["popoverOptionClass", "comboboxOptionClass"] as const)("%s", (name) => {
    const tokens = classes[name].split(" ");
    expect(tokens).toContain("min-h-11");
    expect(tokens).toContain("md:min-h-0");
    // A taller row has to centre its text, or the label sits at the top of it.
    expect(tokens).toContain("items-center");
  });

  // Padding, not a minimum height, because centring would take `flex`, and a
  // flex row collapses the space between mixed children: "Move to
  // <strong>Done</strong>" would read "Move toDone". 20px of text and 12px either
  // side is 44px.
  it("menuItemClass stays a block and reaches 44px by padding", () => {
    const tokens = classes.menuItemClass.split(" ");
    expect(tokens).toContain("block");
    expect(tokens).not.toContain("flex");
    expect(tokens).toContain("text-sm");
    expect(tokens).toContain("py-3");
    expect(tokens).toContain("md:py-1");
  });
});

describe("a panel of 44px rows can still reach its last row", () => {
  it.each(["menuClass", "popoverPanelClass"] as const)("%s scrolls within the space it has", (name) => {
    const tokens = classes[name].split(" ");
    expect(tokens).toContain("max-h-(--available-height)");
    expect(tokens).toContain("overflow-y-auto");
  });
});

/**
 * The five button strings that shipped in 0.5.0, written out. A consumer
 * pinned to a minor renders the same pixels from every one of these, so a change
 * to one is a visible change here, not a quiet one (a new variant, #37, was added
 * beside them and moved none). Each gained the pending look's `aria-disabled:`
 * tokens (§8 "A pending button keeps focus"), which draw only on an element
 * with `aria-disabled="true"`.
 */
describe("the existing button strings are held literally", () => {
  const touch = "min-h-11 min-w-11 md:min-h-0 md:min-w-0";
  const ring = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-deep";

  it.each([
    ["primaryButtonClass", `${touch} rounded-md bg-teal-deep px-3 py-2 text-sm font-semibold text-paper hover:bg-navy disabled:opacity-50 aria-disabled:opacity-50 forced-colors:aria-disabled:text-[GrayText] forced-colors:aria-disabled:border-[GrayText] ${ring}`],
    ["subtleButtonClass", `${touch} rounded-md border border-grid-strong px-2.5 py-1.5 text-xs text-ink hover:bg-teal-soft disabled:opacity-50 aria-disabled:opacity-50 forced-colors:aria-disabled:text-[GrayText] forced-colors:aria-disabled:border-[GrayText] ${ring}`],
    ["warnButtonClass", `${touch} rounded-md border border-warm-fg/70 px-2.5 py-1.5 text-xs text-warm-fg hover:bg-warm-bg disabled:opacity-50 aria-disabled:opacity-50 forced-colors:aria-disabled:text-[GrayText] forced-colors:aria-disabled:border-[GrayText] ${ring}`],
    ["iconButtonClass", `${touch} inline-flex items-center justify-center rounded-md p-1.5 text-ink-muted hover:bg-teal-soft hover:text-ink disabled:opacity-50 aria-disabled:opacity-50 forced-colors:aria-disabled:text-[GrayText] forced-colors:aria-disabled:border-[GrayText] ${ring}`],
    ["warnIconButtonClass", `${touch} inline-flex items-center justify-center rounded-md p-1.5 text-warm-fg hover:bg-warm-bg disabled:opacity-50 aria-disabled:opacity-50 forced-colors:aria-disabled:text-[GrayText] forced-colors:aria-disabled:border-[GrayText] ${ring}`],
  ])("%s", (name, expected) => {
    expect((classes as Record<string, string>)[name]).toBe(expected);
  });
});
