import { parseHwbaString } from "../../src/colorModels/hwbString";

describe("parseHwbaString regex parsing", () => {
  it("parses HWB strings with decimal blackness values starting with a leading dot and multiple decimal digits", () => {
    expect(parseHwbaString("hwb(0 20% .25%)")).toEqual({ r: 254.3625, g: 51, b: 51, a: 1 });
  });
});
