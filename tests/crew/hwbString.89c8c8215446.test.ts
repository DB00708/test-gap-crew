import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString scientific notation in whiteness", () => {
  it("parses HWB strings with multi-digit exponent scientific notation in whiteness", () => {
    expect(parseHwbaString("hwb(0 1e10% 0%)")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseHwbaString("hwb(0 1e+10% 0%)")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
  });
});
