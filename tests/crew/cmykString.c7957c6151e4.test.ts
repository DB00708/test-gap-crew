import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString", () => {
  it("parses CMYK strings with explicit signs on the magenta component", () => {
    expect(parseCmykaString("device-cmyk(0% +100% 100% 0%)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 1,
    });
  });
});
