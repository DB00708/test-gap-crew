declare module "node:test" {
  export function describe(name: string, fn: () => void | Promise<void>): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
  export function beforeEach(fn: () => void | Promise<void>): void;
  export function afterEach(fn: () => void | Promise<void>): void;
}

declare module "node:assert" {
  import * as assert from "assert";
  export = assert;
}

declare module "node:child_process" {
  import * as cp from "child_process";
  export = cp;
}

declare module "node:fs" {
  import * as fs from "fs";
  export = fs;
}

declare module "node:path" {
  import * as path from "path";
  export = path;
}
