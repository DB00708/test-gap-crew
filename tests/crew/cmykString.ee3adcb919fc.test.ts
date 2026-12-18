import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant test ee3adcb919fc", () => {
  it("parses device-cmyk string with leading dot decimal alpha component", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 0% / .5)")).toEqual({
      r: 255,
      g: 255,
      b: 255,
      a: 0.5,
    });
  });
});
