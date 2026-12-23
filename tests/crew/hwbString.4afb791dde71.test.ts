import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString alpha scientific notation parsing", () => {
  it("parses HWB strings with scientific notation exponent without explicit sign in alpha component", () => {
    expect(parseHwbaString("hwb(0 0% 0% / 5e1%)")).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
  });
});
