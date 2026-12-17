import {
  clampRgba,
  roundRgba,
  parseRgba,
  linearizeRgbChannel,
  unlinearizeRgbChannel,
} from "../../src/colorModels/rgb";

describe("rgb", () => {
  it("parses valid RGBA objects and returns null when any required RGB component is missing", () => {
    expect(parseRgba({ r: 255, g: 0, b: 0 })).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseRgba({ r: 255, g: 0, b: 0, a: 0.5 })).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
    expect(parseRgba({ r: 255, g: 0 })).toBeNull();
    expect(parseRgba({ r: 255, b: 0 })).toBeNull();
    expect(parseRgba({ g: 0, b: 0 })).toBeNull();
  });

  it("clamps RGBA values to valid ranges", () => {
    expect(clampRgba({ r: 300, g: -20, b: 128, a: 2 })).toEqual({ r: 255, g: 0, b: 128, a: 1 });
  });

  it("rounds RGBA values accurately", () => {
    expect(roundRgba({ r: 255.4, g: 0.6, b: 128.1, a: 0.5555 })).toEqual({
      r: 255,
      g: 1,
      b: 128,
      a: 0.556,
    });
  });

  it("linearizes and unlinearizes RGB channels", () => {
    expect(linearizeRgbChannel(0)).toBe(0);
    expect(linearizeRgbChannel(10.31475)).toBe(Math.pow((0.04045 + 0.055) / 1.055, 2.4));
    expect(linearizeRgbChannel(255)).toBe(1);
    expect(unlinearizeRgbChannel(0)).toBe(0);
    expect(unlinearizeRgbChannel(1)).toBeCloseTo(255);
  });
});
