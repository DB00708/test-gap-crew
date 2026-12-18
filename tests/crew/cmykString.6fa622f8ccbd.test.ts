import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString", () => {
  it("parses CMYK strings with multiple spaces between yellow and key components", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0%  0%)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
