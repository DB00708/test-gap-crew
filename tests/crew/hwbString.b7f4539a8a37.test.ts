import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString whitespace after hue", () => {
  it("parses HWB strings with multiple spaces between hue and whiteness", () => {
    expect(parseHwbaString("hwb(0   0% 0%)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
  });
});
