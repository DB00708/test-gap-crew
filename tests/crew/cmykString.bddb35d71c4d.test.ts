import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString key component with plus sign", () => {
  it("parses CMYK strings with explicit plus sign in key component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% +0%)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
