import { parseCmyka } from "../../src/colorModels/cmyk";

describe("parseCmyka", () => {
  it("returns null if any required CMYK channel is missing", () => {
    expect(parseCmyka({ m: 0, y: 0, k: 0 })).toBeNull();
    expect(parseCmyka({ c: 0, y: 0, k: 0 })).toBeNull();
    expect(parseCmyka({ c: 0, m: 0, k: 0 })).toBeNull();
    expect(parseCmyka({ c: 0, m: 0, y: 0 })).toBeNull();
    expect(parseCmyka({})).toBeNull();
  });
});
