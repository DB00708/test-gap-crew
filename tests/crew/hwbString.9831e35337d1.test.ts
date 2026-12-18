import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString signed blackness parsing", () => {
  it("parses HWB strings with negative blackness values", () => {
    expect(parseHwbaString("hwb(0 20% -10%)")).toEqual({ r: 255, g: 51, b: 51, a: 1 });
  });
});
