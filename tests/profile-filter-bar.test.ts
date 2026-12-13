import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import { createProfileFilterBar } from "../src/application/profile-filter-bar";
import { popupCopy } from "../src/application/popup-localization";
import { PROFILE_ORDERS } from "../src/domain/profile-order";

// The two controls that decide what the role list shows.

const copy = popupCopy("en");

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

// A keydown carrying only what the handler reads: the key, whether the IME is
// still composing with it, and a record of whether the default was suppressed.
const keydown = (key: string, isComposing = false) => {
  const state = { prevented: false };
  return {
    event: {
      key,
      isComposing,
      preventDefault: () => {
        state.prevented = true;
      },
    } as unknown,
    state,
  };
};

const barWith = (handled = true) => {
  const queries: string[] = [];
  const orders: string[] = [];
  const navigated: string[] = [];
  let locale: "en" | "ja" = "en";
  const bar = createProfileFilterBar({
    document,
    locale: () => locale,
    onQuery: (query) => queries.push(query),
    onOrder: (order) => orders.push(order),
    onNavigate: (key) => {
      navigated.push(key);
      return handled;
    },
  });
  const element = bar.element as unknown as FakeElement;
  const find = (id: string): FakeElement => {
    const found = element.children.find((child) => child.id === id);
    if (!found) throw new Error(`no ${id}`);
    return found;
  };
  return {
    bar,
    element,
    queries,
    orders,
    navigated,
    search: find("search"),
    order: find("profile-order"),
    setLocale: (next: "en" | "ja") => {
      locale = next;
    },
  };
};

describe("Typing to find a role", () => {
  it("reports what was typed, as it is typed", () => {
    const { search, queries } = barWith();

    search.value = "prod";
    search.dispatch("input");

    expect(queries).toEqual(["prod"]);
  });

  // Type, then Enter: the row that was narrowed down to is one key away.
  it("hands the list the keys that belong to it", () => {
    const { search, navigated } = barWith();

    for (const key of ["ArrowDown", "ArrowUp", "Enter"]) {
      const { event, state } = keydown(key);
      search.dispatch("keydown", event);
      expect(state.prevented, key).toBe(true);
    }

    expect(navigated).toEqual(["down", "up", "enter"]);
  });

  // Typing Japanese means composing: the arrows walk the candidate list and
  // Enter commits the candidate. Taking those keys for the list means the box
  // can never be typed into at all — Enter opens whatever row was already
  // selected instead of committing what was typed.
  it("leaves the keys the IME is composing with to the IME", () => {
    const { search, navigated } = barWith();

    for (const key of ["ArrowDown", "ArrowUp", "Enter"]) {
      const { event, state } = keydown(key, true);
      search.dispatch("keydown", event);
      expect(state.prevented, key).toBe(false);
    }

    expect(navigated).toEqual([]);
  });

  // The popup exists to reach one profile out of hundreds, and typing is how
  // that is done — so the first keystroke must not be swallowed by a load
  // finishing underneath it.
  it("can be focused before anything has loaded", () => {
    const { bar, search } = barWith();

    bar.focus();

    expect(search.focused).toBe(1);
  });
});

describe("The two captions that are not on screen", () => {
  // Two visible captions would cost two lines of a list that owns the whole
  // height of the window, to say what the placeholder and the option names
  // already say. They are hidden VISUALLY and not removed, which is the only
  // reason dropping them is affordable.
  it("are still there for anyone not looking at the screen", () => {
    const { element } = barWith();

    const labels = element.children.filter(
      (child) => child.tagName === "label",
    );
    expect(labels).toHaveLength(2);
    for (const label of labels)
      expect(label.className, label.htmlFor).toContain("visually-hidden");

    const named = labels.map((label) => label.htmlFor).sort();
    expect(named).toEqual(["profile-order", "search"]);
    // Each one points at a control that exists, and says something.
    expect(element.children.find((c) => c.id === "search")?.placeholder).toBe(
      copy.searchPlaceholder,
    );
    expect(labels[0].textContent).toBe(copy.searchProfiles);
  });
});

describe("Choosing an order", () => {
  it("offers every order there is, named in the reader's language", () => {
    const { order } = barWith();

    expect(order.options.map((option) => option.value)).toEqual([
      ...PROFILE_ORDERS,
    ]);
    for (const option of order.options)
      expect(option.textContent).toBe(copy.profileOrderNames[option.value]);
  });

  it("reports a choice the reader made", () => {
    const { order, orders } = barWith();

    order.value = "usage";
    order.dispatch("change");

    expect(orders).toEqual(["usage"]);
  });

  // The element can be given any value by anything holding it, and an order
  // that does not exist is not a preference — passing it on would send the list
  // a sort it cannot perform.
  it("discards a value that is not an order at all", () => {
    const { order, orders } = barWith();

    order.value = "by-vibes";
    order.dispatch("change");

    expect(orders).toEqual([]);
  });

  // Reflecting the stored preference is the page telling the bar what is
  // already true. Calling back would persist a preference nobody chose.
  it("shows the stored preference without reporting it as a choice", () => {
    const { bar, order, orders } = barWith();

    bar.setOrder("priority");

    expect(order.value).toBe("priority");
    expect(orders).toEqual([]);
  });

  it("falls back to the default rather than showing an order that does not exist", () => {
    const { bar, order } = barWith();

    bar.setOrder("nonsense" as never);

    expect(order.value).toBe("name");
  });
});

describe("Changing language", () => {
  it("says everything again, including the names of the orders", () => {
    const bar = barWith();
    const ja = popupCopy("ja");

    bar.setLocale("ja");
    bar.bar.applyLocale();

    expect(bar.search.placeholder).toBe(ja.searchPlaceholder);
    expect(bar.order.options[0].textContent).toBe(
      ja.profileOrderNames[bar.order.options[0].value],
    );
  });
});
