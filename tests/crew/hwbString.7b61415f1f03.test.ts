import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString signed whiteness parsing", () => {
  it("parses HWB strings with explicit leading signs in the whiteness component", () => {
    expect(parseHwbaString("hwb(0 +20% 30%)")).toEqual(parseHwbaString("hwb(0 20% 30%)"));
    expect(parseHwbaString("hwb(0 +20% 30%)")).toEqual({ r: 178.5, g: 51, b: 51, a: 1 });
  });
});
