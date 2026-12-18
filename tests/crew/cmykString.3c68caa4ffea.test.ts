import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString mutant tests", () => {
  it("returns null when the magenta component has a dot followed by non-digits", () => {
    expect(parseCmykaString("device-cmyk(0% .a% 0% 0%)")).toBeNull();
  });
});
