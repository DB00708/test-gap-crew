import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString whiteness decimal parsing", () => {
  it("parses HWB strings with multi-digit decimal whiteness values", () => {
    expect(parseHwbaString("hwb(0 12.34% 0%)")).not.toBeNull();
  });
});
