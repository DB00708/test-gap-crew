import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString parse alpha without space after slash", () => {
  it("parses CMYK strings with alpha value when there is no space after the slash", () => {
    expect(parseCmykaString("device-cmyk(0% 100% 100% 0%/0.5)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0.5,
    });
  });
});
