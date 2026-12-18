import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString scientific notation in black component", () => {
  it("parses CMYK strings with scientific notation containing sign in the black component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 1e+2%)")).toEqual({
      r: 0,
      g: 0,
      b: 0,
      a: 1,
    });
    expect(parseCmykaString("device-cmyk(0% 0% 0% 1e-1%)")).not.toBeNull();
  });
});
