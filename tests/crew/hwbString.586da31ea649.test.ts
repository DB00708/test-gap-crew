import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString alpha slash parsing", () => {
  it("parses HWB strings without whitespace after the slash separator", () => {
    expect(parseHwbaString("hwb(0 0% 0%/0.5)")).toEqual({ r: 255, g: 0, b: 0, a: 0.5 });
  });
});
