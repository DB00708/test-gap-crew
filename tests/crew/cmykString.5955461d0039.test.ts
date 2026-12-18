import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString parse alpha with explicit plus sign", () => {
  it("parses CMYK string with explicit plus sign in alpha component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 0% / +0.5)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 0.5,
    });
  });
});
