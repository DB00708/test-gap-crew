import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString decimal alpha parsing", () => {
  it("parses HWB strings with alpha given as a leading-dot decimal with multiple digits", () => {
    expect(parseHwbaString("hwb(0 0% 0% / .25)")).toEqual({ r: 255, g: 0, b: 0, a: 0.25 });
  });
});
