import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString whiteness leading decimal parsing", () => {
  it("parses HWB strings with whiteness values having leading decimal points and multiple digits", () => {
    expect(parseHwbaString("hwb(0 .25% 0%)")).toEqual(parseHwbaString("hwb(0 0.25% 0%)"));
    expect(parseHwbaString("hwb(0 .25% 0%)")).not.toBeNull();
  });
});
