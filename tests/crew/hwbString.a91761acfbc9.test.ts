import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString alpha sign parsing", () => {
  it("parses HWB strings with explicit sign in the alpha component", () => {
    expect(parseHwbaString("hwb(0 0% 0% / +0.5)")).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
    expect(parseHwbaString("hwb(0 0% 0% / +50%)")).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
  });
});
