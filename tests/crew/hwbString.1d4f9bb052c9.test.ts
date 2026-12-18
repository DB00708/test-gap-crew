import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString exponential hue parsing", () => {
  it("parses HWB strings with scientific notation containing signs in hue", () => {
    expect(parseHwbaString("hwb(1e+2 0% 0%)")).toEqual(parseHwbaString("hwb(100 0% 0%)"));
    expect(parseHwbaString("hwb(1e-1 0% 0%)")).toEqual(parseHwbaString("hwb(0.1 0% 0%)"));
  });
});
