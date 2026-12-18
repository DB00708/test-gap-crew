import { parseHslaString } from "../../src/colorModels/hslString";

describe("parseHslaString", () => {
  it("rejects comma-separated HSL strings with non-whitespace trailing characters in alpha", () => {
    expect(parseHslaString("hsla(0, 100%, 50%, 0.5foo)")).toBeNull();
  });
});
