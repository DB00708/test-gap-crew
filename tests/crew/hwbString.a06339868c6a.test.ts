import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString scientific notation in blackness", () => {
  it("parses HWB strings with scientific notation containing exponent sign in blackness", () => {
    expect(parseHwbaString("hwb(0 10% 1e+1%)")).toEqual(parseHwbaString("hwb(0 10% 10%)"));
  });
});
