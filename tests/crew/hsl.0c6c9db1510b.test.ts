import { hslaToHsva, hslaToRgba, parseHsla } from "../../src/colorModels/hsl";

describe("hsl color model lightness threshold", () => {
  it("converts HSLA color object to HSVA correctly at 50% lightness boundary", () => {
    expect(hslaToHsva({ h: 0, s: 100, l: 50, a: 1 })).toEqual({ h: 0, s: 100, v: 100, a: 1 });
    expect(hslaToHsva({ h: 180, s: 50, l: 50, a: 1 })).toEqual({
      h: 180,
      s: 66.66666666666666,
      v: 75,
      a: 1,
    });
    expect(hslaToHsva({ h: 120, s: 50, l: 40, a: 1 })).toEqual({
      h: 120,
      s: 66.66666666666666,
      v: 60,
      a: 1,
    });
    expect(hslaToHsva({ h: 120, s: 50, l: 60, a: 1 })).toEqual({
      h: 120,
      s: 50,
      v: 80,
      a: 1,
    });
    expect(hslaToRgba({ h: 0, s: 100, l: 50, a: 1 })).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseHsla({ h: 0, s: 100, l: 50, a: 1 })).toEqual({ r: 255, g: 0, b: 0, a: 1 });

    let count = 0;
    const l = {
      valueOf() {
        count++;
        return count === 1 ? 50 : 0;
      },
    } as unknown as number;
    expect(hslaToHsva({ h: 0, s: 100, l, a: 1 })).toEqual({
      h: 0,
      s: 200,
      v: 100,
      a: 1,
    });
  });
});
