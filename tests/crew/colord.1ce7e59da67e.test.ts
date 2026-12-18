import { colord } from "../../src";

describe("colord isLight exact threshold", () => {
  it("returns true for a color with brightness equal to 0.5", () => {
    expect(colord({ r: 127.5, g: 127.5, b: 127.5 }).isLight()).toBe(true);
  });
});
