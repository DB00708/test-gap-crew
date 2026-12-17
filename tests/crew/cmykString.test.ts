import { parseCmykaString, rgbaToCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString", () => {
  it("rejects CMYK strings with leading characters before device-cmyk", () => {
    expect(parseCmykaString("prefix device-cmyk(0% 0% 0% 0%)")).toBeNull();
    expect(parseCmykaString("foo device-cmyk(0% 100% 100% 0%)")).toBeNull();
  });

  it("rejects CMYK strings with trailing characters after the closing parenthesis", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 0%) trailing")).toBeNull();
    expect(parseCmykaString("device-cmyk(0% 100% 100% 0%)foo")).toBeNull();
  });

  it("parses valid CMYK strings", () => {
    expect(parseCmykaString("device-cmyk(0% 100% 100% 0%)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCmykaString("device-cmyk(+0% 100% 100% 0%)")).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseCmykaString("device-cmyk(0% 100% 100% 0% / 0.5)")).toEqual({
      r: 255,
      g: 0,
      b: 0,
      a: 0.5,
    });
  });

  it("converts RGBA to CMYK string", () => {
    expect(rgbaToCmykaString({ r: 255, g: 0, b: 0, a: 1 })).toBe("device-cmyk(0% 100% 100% 0%)");
    expect(rgbaToCmykaString({ r: 255, g: 0, b: 0, a: 0.5 })).toBe(
      "device-cmyk(0% 100% 100% 0% / 0.5)"
    );
  });
});
