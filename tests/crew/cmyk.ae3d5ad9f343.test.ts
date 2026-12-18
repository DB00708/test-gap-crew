import { parseCmyka } from "../../src/colorModels/cmyk";

describe("parseCmyka", () => {
  it("returns null when a color component is missing even if k is present", () => {
    expect(parseCmyka({ m: 10, y: 10, k: 10 } as any)).toBeNull();
    expect(parseCmyka({ c: 10, y: 10, k: 10 } as any)).toBeNull();
    expect(parseCmyka({ c: 10, m: 10, k: 10 } as any)).toBeNull();
  });
});
