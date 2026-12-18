import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString black component decimal starting with a dot", () => {
  it("parses CMYK strings with multi-digit decimals starting with a dot for the black component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% .50)")).toEqual({
      r: 128,
      g: 128,
      b: 128,
      a: 1,
    });
  });
});
