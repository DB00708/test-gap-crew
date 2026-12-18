import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString whiteness exponential parsing", () => {
  it("parses HWB strings with scientific notation containing signs in whiteness", () => {
    expect(parseHwbaString("hwb(0 1e+1% 0%)")).toEqual(parseHwbaString("hwb(0 10% 0%)"));
    expect(parseHwbaString("hwb(0 1e-1% 0%)")).toEqual(parseHwbaString("hwb(0 0.1% 0%)"));
  });
});
