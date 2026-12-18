import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString end anchor validation", () => {
  it("rejects HWB strings with trailing characters after closing parenthesis", () => {
    expect(parseHwbaString("hwb(0 0% 0%) extra")).toBeNull();
  });
});
