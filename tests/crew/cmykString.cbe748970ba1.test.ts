import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("parseCmykaString key number component", () => {
  it("parses CMYK strings where key is specified as a number without percentage", () => {
    expect(parseCmykaString("device-cmyk(0 0 0 0.5)")).toEqual({
      r: 128,
      g: 128,
      b: 128,
      a: 1,
    });
  });
});
