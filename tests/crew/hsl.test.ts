import {
  clampHsla,
  roundHsla,
  parseHsla,
  hslaToHsva,
  hsvaToHsla,
  hslaToRgba,
  rgbaToHsla,
} from "../../src/colorModels/hsl";

describe("hsl", () => {
  it("converts HSLA color object to HSVA color object correctly across lightness thresholds", () => {
    expect(hslaToHsva({ h: 0, s: 100, l: 50, a: 1 })).toEqual({ h: 0, s: 100, v: 100, a: 1 });
    expect(hslaToHsva({ h: 120, s: 50, l: 40, a: 1 })).toEqual({
      h: 120,
      s: 66.66666666666666,
      v: 60,
      a: 1,
    });
    expect(hslaToHsva({ h: 120, s: 50, l: 60, a: 1 })).toEqual({ h: 120, s: 50, v: 80, a: 1 });
    expect(hslaToHsva({ h: 0, s: 0, l: 50, a: 1 })).toEqual({ h: 0, s: 0, v: 50, a: 1 });
  });

  it("converts HSLA to RGBA and RGBA to HSLA", () => {
    expect(hslaToRgba({ h: 0, s: 100, l: 50, a: 1 })).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(rgbaToHsla({ r: 255, g: 0, b: 0, a: 1 })).toEqual({ h: 0, s: 100, l: 50, a: 1 });
  });

  it("converts HSVA to HSLA across lightness thresholds", () => {
    expect(hsvaToHsla({ h: 0, s: 100, v: 100, a: 1 })).toEqual({ h: 0, s: 100, l: 50, a: 1 });
    expect(hsvaToHsla({ h: 120, s: 50, v: 80, a: 1 })).toEqual({ h: 120, s: 50, l: 60, a: 1 });
    expect(hsvaToHsla({ h: 120, s: 40, v: 50, a: 1 })).toEqual({
      h: 120,
      s: 25,
      l: 40,
      a: 1,
    });
    expect(hsvaToHsla({ h: 0, s: 0, v: 50, a: 1 })).toEqual({ h: 0, s: 0, l: 50, a: 1 });
    expect(hsvaToHsla({ h: 0, s: 0, v: 0, a: 1 })).toEqual({ h: 0, s: 0, l: 0, a: 1 });
    expect(hsvaToHsla({ h: 0, s: 0, v: 100, a: 1 })).toEqual({ h: 0, s: 0, l: 100, a: 1 });
  });

  it("parses valid HSLA objects and returns null for missing required fields", () => {
    expect(parseHsla({ h: 0, s: 100, l: 50 })).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseHsla({ h: 0, s: 100 })).toBeNull();
  });

  it("clamps HSLA values to valid ranges", () => {
    expect(clampHsla({ h: 360, s: 120, l: -10, a: 2 })).toEqual({ h: 0, s: 100, l: 0, a: 1 });
  });

  it("rounds HSLA values accurately", () => {
    expect(roundHsla({ h: 120.4, s: 50.5, l: 40.2, a: 0.5555 })).toEqual({
      h: 120,
      s: 51,
      l: 40,
      a: 0.556,
    });
  });
});
