import { colord } from "../../src";

describe("colord isDark exact threshold", () => {
  it("returns false for a color with brightness equal to 0.5", () => {
    expect(colord({ r: 90, g: 150, b: 110 }).isDark()).toBe(false);
    expect(colord({ r: 127.5, g: 127.5, b: 127.5 }).isDark()).toBe(false);
  });
});
