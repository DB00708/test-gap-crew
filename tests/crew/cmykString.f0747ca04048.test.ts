import { parseCmykaString } from "../../src/colorModels/cmykString";

describe("cmykString parse invalid alpha trailing characters", () => {
  it("returns null when alpha component has non-whitespace trailing characters", () => {
    expect(parseCmykaString("device-cmyk(0% 0% 0% 0% / 1foo)")).toBeNull();
  });
});
