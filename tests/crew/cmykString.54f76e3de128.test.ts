import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString yellow component leading decimal point", () => {
  it("parses CMYK strings with a leading decimal point in the yellow component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% .5% 0%)")).toEqual({
      r: 255,
      g: 255,
      b: 254,
      a: 1,
    });
  });
});
