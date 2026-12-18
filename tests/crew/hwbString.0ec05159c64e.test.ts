import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString whitespace parsing", () => {
  it("parses HWB strings with multiple spaces between whiteness and blackness", () => {
    expect(parseHwbaString("hwb(0 20%  30%)")).toEqual(parseHwbaString("hwb(0 20% 30%)"));
  });
});
