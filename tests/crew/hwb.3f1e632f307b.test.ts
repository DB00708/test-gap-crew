import { hwbaToRgba, parseHwba } from "../../src/colorModels/hwb";

describe("hwb color model whiteness and blackness boundary", () => {
  it("converts HWBA to RGBA correctly when whiteness and blackness sum to exactly 100", () => {
    expect(hwbaToRgba({ h: 180, w: 0, b: 100, a: 1 })).toEqual({ r: 0, g: 0, b: 0, a: 1 });
    expect(hwbaToRgba({ h: 90, w: 50, b: 50, a: 1 })).toEqual({ r: 127.5, g: 127.5, b: 127.5, a: 1 });
    expect(hwbaToRgba({ h: 240, w: 20, b: 80, a: 1 })).toEqual({ r: 51, g: 51, b: 51, a: 1 });
    expect(parseHwba({ h: 180, w: 0, b: 100, a: 1 })).toEqual({ r: 0, g: 0, b: 0, a: 1 });
  });
});
