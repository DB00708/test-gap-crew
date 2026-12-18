import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString blackness multiple decimal digits parsing", () => {
  it("parses HWB strings with multiple decimal digits in blackness value", () => {
    expect(parseHwbaString("hwb(0 0% 20.12%)")).toEqual({ r: 203.694, g: 0, b: 0, a: 1 });
  });
});
