import { parseCmyka } from "../../src/colorModels/cmyk";

describe("parseCmyka", () => {
  it("returns null when cyan or magenta channel is missing", () => {
    expect(parseCmyka({ m: 10, y: 20, k: 30 })).toBeNull();
    expect(parseCmyka({ c: 10, y: 20, k: 30 })).toBeNull();
  });
});
