import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString multi-digit exponential hue parsing", () => {
  it("parses HWB strings with multi-digit exponents in scientific notation hue", () => {
    expect(parseHwbaString("hwb(1e10 0% 0%)")).not.toBeNull();
    expect(parseHwbaString("hwb(1e10 0% 0%)")).toEqual(parseHwbaString("hwb(10000000000 0% 0%)"));
  });
});
