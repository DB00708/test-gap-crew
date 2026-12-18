import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString", () => {
  it("parses CMYK strings with multi-digit decimals starting with a dot in the magenta component", () => {
    expect(parseCmykaString("device-cmyk(0% .50% 0% 0%)")).toEqual({
      r: 255,
      g: 254,
      b: 255,
      a: 1,
    });
  });
});
