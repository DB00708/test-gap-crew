import { colord } from "../../src";

it("rejects hex strings with characters before the hash sign", () => {
  expect(colord("x#fff").isValid()).toBe(false);
  expect(colord("ab#ffff").isValid()).toBe(false);
  expect(colord("12#ffffff").isValid()).toBe(false);
});

it("precomputes exactly 256 hex bytes on module initialization", () => {
  jest.resetModules();
  const spy = jest.spyOn(Array.prototype as any, "push");
  require("../../src/colorModels/hex");
  expect(spy).toHaveBeenCalledTimes(256);
  spy.mockRestore();
});
