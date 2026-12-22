import { parseHex, rgbaToHex } from "../../src/colorModels/hex";

describe("hex color model byte formatting and bounds", () => {
  it("converts RGBA object to hexadecimal string for boundary byte values", () => {
    expect(rgbaToHex({ r: 0, g: 15, b: 16, a: 1 })).toBe("#000f10");
    expect(rgbaToHex({ r: 255, g: 255, b: 255, a: 1 })).toBe("#ffffff");
    expect(rgbaToHex({ r: 255, g: 255, b: 255, a: 0 })).toBe("#ffffff00");
    expect(rgbaToHex({ r: 255, g: 255, b: 255, a: 0.5 })).toBe("#ffffff80");
    expect(rgbaToHex({ r: 256, g: 256, b: 256, a: 1 })).toBe("#ffffff");
    expect(rgbaToHex({ r: -10, g: 0, b: 255, a: 1 })).toBe("#0000ff");
    expect(parseHex("#000f10")).toEqual({ r: 0, g: 15, b: 16, a: 1 });
  });

  it("formats every byte from 0 to 255 correctly into hex strings", () => {
    for (let i = 0; i < 256; i++) {
      const hex = i.toString(16).padStart(2, "0");
      expect(rgbaToHex({ r: i, g: i, b: i, a: 1 })).toBe(`#${hex}${hex}${hex}`);
    }
  });

  it("formats alpha bytes from 0 to 255 into 2-digit hex representations", () => {
    for (let i = 0; i <= 255; i++) {
      if (i === 255) {
        expect(rgbaToHex({ r: 0, g: 0, b: 0, a: i / 255 })).toBe("#000000");
      } else {
        const hex = i.toString(16).padStart(2, "0");
        expect(rgbaToHex({ r: 0, g: 0, b: 0, a: i / 255 })).toBe(`#000000${hex}`);
      }
    }
  });
});
