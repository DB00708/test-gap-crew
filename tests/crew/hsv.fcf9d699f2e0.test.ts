import { hsvaToRgba } from "../../src/colorModels/hsv";

describe("hsvaToRgba channel normalizes negative zero", () => {
  it("ensures RGB channels return positive zero rather than negative zero", () => {
    const result = hsvaToRgba({ h: 0, s: 0, v: -0, a: 1 });
    expect(result.r).toBe(0);
    expect(result.g).toBe(0);
    expect(result.b).toBe(0);
    expect(Object.is(result.r, 0)).toBe(true);
    expect(Object.is(result.g, 0)).toBe(true);
    expect(Object.is(result.b, 0)).toBe(true);
  });
});
