import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString blackness scientific notation parsing", () => {
  it("parses HWB strings with multi-digit exponents in blackness scientific notation", () => {
    expect(parseHwbaString("hwb(0 0% 1e10%)")).toEqual({ r: 0, g: 0, b: 0, a: 1 });
  });
});
