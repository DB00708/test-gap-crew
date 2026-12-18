import { parseHex, rgbaToHex } from "../../src/colorModels/hex";

describe("hex color model byte formatting and bounds", () => {
  it("converts RGBA object to hexadecimal string for boundary byte values", () => {
    expect(rgbaToHex({ r: 0, g: 15, b: 16, a: 1 })).toBe("#000f10");
    expect(rgbaToHex({ r: 255, g: 255, b: 255, a: 1 })).toBe("#ffffff");
    expect(rgbaToHex({ r: 255, g: 255, b: 255, a: 0 })).toBe("#ffffff00");
    expect(rgbaToHex({ r: 255, g: 255, b: 255, a: 0.5 })).toBe("#ffffff80");
    expect(rgbaToHex({ r: 256, g: 256, b: 256, a: 1 })).toBe("#ffffff");
    expect(parseHex("#000f10")).toEqual({ r: 0, g: 15, b: 16, a: 1 });
  });
});
