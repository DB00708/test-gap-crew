import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant test e2a29cf9e03f", () => {
  it("parses scientific notation in cyan component without explicit sign in exponent", () => {
    expect(parseCmykaString("device-cmyk(1e1% 0% 0% 0%)")).toEqual({
      r: 230,
      g: 255,
      b: 255,
      a: 1,
    });
  });
});
