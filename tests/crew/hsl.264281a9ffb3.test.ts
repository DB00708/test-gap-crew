import { hsvaToHsla } from "../../src/colorModels/hsl";

describe("hsvaToHsla lightness threshold boundary", () => {
  it("converts HSVA to HSLA correctly when hh equals 100 at the 50% lightness boundary", () => {
    expect(hsvaToHsla({ h: 180, s: 40, v: 62.5, a: 0.8 })).toEqual({
      h: 180,
      s: 25,
      l: 50,
      a: 0.8,
    });
    expect(hsvaToHsla({ h: 0, s: 100, v: 100, a: 1 })).toEqual({
      h: 0,
      s: 100,
      l: 50,
      a: 1,
    });
    expect(hsvaToHsla({ h: 120, s: 40, v: 50, a: 1 })).toEqual({
      h: 120,
      s: 25,
      l: 40,
      a: 1,
    });
    expect(hsvaToHsla({ h: 120, s: 50, v: 80, a: 1 })).toEqual({
      h: 120,
      s: 50,
      l: 60,
      a: 1,
    });
    expect(hsvaToHsla({ h: 0, s: 0, v: 50, a: 1 })).toEqual({
      h: 0,
      s: 0,
      l: 50,
      a: 1,
    });
  });
});
