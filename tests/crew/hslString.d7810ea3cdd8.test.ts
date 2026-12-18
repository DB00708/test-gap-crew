import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString comma-separated HSL with leading dot and multiple decimal places in saturation", () => {
  it("parses comma-separated HSL strings with leading dot decimal saturation values having multiple digits", () => {
    expect(parseHslaString("hsl(0, .25%, 50%)")).toEqual({
      r: 127.81875,
      g: 127.18125,
      b: 127.18125,
      a: 1,
    });
  });
});
