import { afterEach, describe, expect, it } from "vitest";

import { landOnNewPage } from "@/lib/focus";

const settled = () => new Promise((r) => setTimeout(r));
let stop = () => {};
afterEach(() => {
  stop();
  document.body.innerHTML = "";
});
const main = () => document.querySelector("main")!;

describe("focus on a page that was just opened", () => {
  it("goes to its title", () => {
    document.body.innerHTML = "<main><h1>Calendar</h1></main>";
    stop = landOnNewPage();
    expect(document.querySelector("h1")).toHaveFocus();
  });

  it("goes to the title once it is there, when the page is still loading", async () => {
    document.body.innerHTML = "<main><p>…</p></main>";
    stop = landOnNewPage();
    expect(main()).toHaveFocus();
    main().innerHTML = "<div><h1>Calendar</h1></div>";
    await settled();
    expect(document.querySelector("h1")).toHaveFocus();
  });

  it("is left alone when the person has moved on by then", async () => {
    document.body.innerHTML = "<button>Menu</button><main></main>";
    stop = landOnNewPage();
    document.querySelector("button")!.focus();
    main().innerHTML = "<h1>Calendar</h1>";
    await settled();
    expect(document.querySelector("button")).toHaveFocus();
  });
});
