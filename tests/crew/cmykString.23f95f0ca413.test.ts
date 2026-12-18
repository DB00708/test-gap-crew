import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString parse yellow component with explicit sign", () => {
  it("parses CMYK strings with an explicit plus sign in the yellow component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% +50% 0%)")).toEqual({
      r: 255,
      g: 255,
      b: 128,
      a: 1,
    });
  });
});
