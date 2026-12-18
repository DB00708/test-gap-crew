import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString start anchor validation", () => {
  it("rejects HWB strings with leading characters before hwb", () => {
    expect(parseHwbaString("prefix hwb(0 0% 0%)")).toBeNull();
  });
});
