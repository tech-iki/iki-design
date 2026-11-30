// @vitest-environment jsdom
/**
 * A pending `Button` keeps keyboard focus and cannot be activated
 * (tech-iki/iki-digital-library #131).
 *
 * The button used to be `disabled` while pending, and a focused button that
 * turns `disabled` drops focus to `<body>`: after Save, a keyboard user began
 * again from the top of the page (WCAG 2.4.3). It is now `aria-disabled`, so
 * it keeps focus and its place in the tab order, and it refuses activation
 * itself. Every path a user has to activate a button is driven here through
 * user-event in a DOM — a click, Enter, Space, and the implicit submission
 * Enter in a text field performs — and each is run once on a button that is
 * not pending, as the control, so a path that does nothing in jsdom cannot
 * pass by doing nothing.
 *
 * What jsdom cannot show is the bug itself: it does not run the focus-fixup
 * step, so a focused button set `disabled` keeps `document.activeElement`
 * there. The loss was confirmed in Chromium (#131); what is held here is that
 * a pending button is never `disabled`, and stays the focused element.
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { Button } from "./components/button.js";
import * as classes from "./ui-classes.js";

afterEach(cleanup);

/** A form with a text field and a Button; the spies say what happened. */
function setup(buttonProps: Partial<ComponentProps<typeof Button>>) {
  const onClick = vi.fn();
  const onSubmit = vi.fn();
  const view = (props: Partial<ComponentProps<typeof Button>>) => (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <label>
        Title <input type="text" name="title" />
      </label>
      <Button onClick={onClick} {...props}>
        Save
      </Button>
      <a href="/next">After</a>
    </form>
  );
  const result = render(view(buttonProps));
  return {
    user: userEvent.setup(),
    onClick,
    onSubmit,
    rerender: (props: Partial<ComponentProps<typeof Button>>) => result.rerender(view(props)),
    field: screen.getByRole("textbox", { name: "Title" }),
  };
}

describe("a pending Button keeps focus (iki-digital-library issue 131)", () => {
  it("stays the focused element when it turns pending, and is not disabled", async () => {
    const { user, rerender } = setup({ type: "submit" });
    await user.tab();
    await user.tab();
    const button = screen.getByRole("button", { name: "Save" });
    expect(document.activeElement).toBe(button);

    rerender({ type: "submit", pending: true });
    const pending = screen.getByRole("button", { name: "Save…" });
    expect(pending).toBe(button);
    expect(document.activeElement).toBe(pending);
    expect((pending as HTMLButtonElement).disabled).toBe(false);
    expect(pending.getAttribute("aria-disabled")).toBe("true");
    expect(pending.getAttribute("aria-busy")).toBe("true");

    rerender({ type: "submit" });
    expect(document.activeElement).toBe(button);
    expect(button.hasAttribute("aria-disabled")).toBe(false);
    expect(button.hasAttribute("aria-busy")).toBe(false);
  });

  it("stays in the tab order while pending", async () => {
    const { user } = setup({ pending: true });
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Save…" }));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("link", { name: "After" }));
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Save…" }));
  });
});

describe("a pending Button cannot be activated (iki-digital-library issue 131)", () => {
  const paths = {
    click: async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole("button")),
    Enter: async (user: ReturnType<typeof userEvent.setup>) => {
      screen.getByRole("button").focus();
      await user.keyboard("{Enter}");
    },
    Space: async (user: ReturnType<typeof userEvent.setup>) => {
      screen.getByRole("button").focus();
      await user.keyboard(" ");
    },
  } as const;

  describe.each(Object.entries(paths))("%s", (_path, activate) => {
    it("the control: a button that is not pending calls onClick and submits", async () => {
      const { user, onClick, onSubmit } = setup({ type: "submit" });
      await activate(user);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it("a pending type=button does not call onClick", async () => {
      const { user, onClick, onSubmit } = setup({ pending: true });
      await activate(user);
      expect(onClick).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
    });

    it("a pending type=submit does not call onClick and does not submit its form", async () => {
      const { user, onClick, onSubmit } = setup({ type: "submit", pending: true });
      await activate(user);
      expect(onClick).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  describe("implicit submission: Enter in a text field of the form", () => {
    it("the control: submits through the default button when it is not pending", async () => {
      const { user, onClick, onSubmit, field } = setup({ type: "submit" });
      await user.type(field, "Minutes{Enter}");
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onSubmit).toHaveBeenCalledTimes(1);
    });

    it("does not submit while the default button is pending", async () => {
      const { user, onClick, onSubmit, field } = setup({ type: "submit", pending: true });
      await user.type(field, "Minutes{Enter}");
      expect(onClick).not.toHaveBeenCalled();
      expect(onSubmit).not.toHaveBeenCalled();
    });
  });

  it("cancels the click it refuses, so the browser's default action does not run", () => {
    const { onClick } = setup({ type: "submit", pending: true });
    const event = new MouseEvent("click", { bubbles: true, cancelable: true });
    screen.getByRole("button").dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(onClick).not.toHaveBeenCalled();
  });

  describe("an ancestor's onClick", () => {
    function inRow(pending: boolean) {
      const onRowClick = vi.fn();
      const onClick = vi.fn();
      render(
        // A clickable row around the button, as a table row with an action can be.
        <div onClick={onRowClick}>
          <Button pending={pending} onClick={onClick}>
            Save
          </Button>
        </div>,
      );
      return { onRowClick, onClick };
    }

    it("the control: is called when the button is not pending", async () => {
      const { onRowClick, onClick } = inRow(false);
      await userEvent.setup().click(screen.getByRole("button"));
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onRowClick).toHaveBeenCalledTimes(1);
    });

    it.each(["click", "Enter", "Space"] as const)("is not called while pending: %s", async (path) => {
      const { onRowClick, onClick } = inRow(true);
      const user = userEvent.setup();
      const button = screen.getByRole("button");
      if (path === "click") await user.click(button);
      else {
        button.focus();
        await user.keyboard(path === "Enter" ? "{Enter}" : " ");
      }
      expect(onClick).not.toHaveBeenCalled();
      expect(onRowClick).not.toHaveBeenCalled();
    });
  });

  it("activates again once it is no longer pending", async () => {
    const { user, onClick, onSubmit, rerender } = setup({ type: "submit", pending: true });
    await user.click(screen.getByRole("button"));
    rerender({ type: "submit" });
    await user.click(screen.getByRole("button"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("a pending Button looks as a disabled one does", () => {
  const VARIANTS = {
    primaryButtonClass: classes.primaryButtonClass,
    subtleButtonClass: classes.subtleButtonClass,
    warnButtonClass: classes.warnButtonClass,
    destructiveButtonClass: classes.destructiveButtonClass,
    iconButtonClass: classes.iconButtonClass,
    warnIconButtonClass: classes.warnIconButtonClass,
  } as const;

  it.each(Object.entries(VARIANTS))("%s carries an aria-disabled: twin of every disabled: utility", (_name, classString) => {
    const tokens = classString.split(" ");
    const disabled = tokens.filter((token) => token.startsWith("disabled:"));
    expect(disabled.length).toBeGreaterThan(0);
    for (const token of disabled) expect(tokens, token).toContain(`aria-${token}`);
    expect(tokens.filter((token) => token.startsWith("aria-disabled:"))).toHaveLength(disabled.length);
  });
});
