import { parseHex, rgbaToHex } from "../../src/colorModels/hex";
import { colord } from "../../src";

describe("hex", () => {
  it("rejects hex strings with leading characters before the hash", () => {
    expect(parseHex("ab#ff0000")).toBeNull();
    expect(parseHex("x#fff")).toBeNull();
    expect(colord("ab#ff0000").isValid()).toBe(false);
    expect(colord("x#fff").isValid()).toBe(false);
  });

  it("converts RGBA object to hex string", () => {
    expect(rgbaToHex({ r: 255, g: 0, b: 128, a: 1 })).toBe("#ff0080");
    expect(rgbaToHex({ r: 255, g: 0, b: 128, a: 0.5 })).toBe("#ff008080");
    expect(rgbaToHex({ r: 0, g: 0, b: 0, a: 0 })).toBe("#00000000");
    expect(rgbaToHex({ r: 256, g: 256, b: 256, a: 1 })).toBe("#ffffff");
  });
});
