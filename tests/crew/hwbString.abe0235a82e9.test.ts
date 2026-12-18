import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString decimal without leading zero", () => {
  it("parses HWB strings with decimal whiteness without a leading zero", () => {
    expect(parseHwbaString("hwb(0 .5% 0%)")).toEqual({ r: 255, g: 1.275, b: 1.275, a: 1 });
  });
});
