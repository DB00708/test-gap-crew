import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString", () => {
  it("parses CMYK strings with a decimal value lacking a leading zero in the key component and rejects invalid decimal formats", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% .5%)")).toEqual({ r: 254, g: 254, b: 254, a: 1 });
    expect(parseCmykaString("device-cmyk(0% 0% 0% .abc%)")).toBeNull();
  });
});
