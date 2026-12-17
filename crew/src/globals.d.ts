declare module "node:test" {
  export function describe(name: string, fn: () => void | Promise<void>): void;
  export function it(name: string, fn: () => void | Promise<void>): void;
  export function beforeEach(fn: () => void | Promise<void>): void;
  export function afterEach(fn: () => void | Promise<void>): void;
}

declare module "node:assert" {
  export function strictEqual(actual: any, expected: any, message?: string | Error): void;
  export function deepStrictEqual(actual: any, expected: any, message?: string | Error): void;
  export function ok(value: any, message?: string | Error): void;
  export function fail(message?: string | Error): never;
  export function rejects(asyncFn: () => Promise<any>, expected?: any): Promise<void>;
  export function throws(fn: () => any, expected?: any): void;
  export function match(value: string, regExp: RegExp, message?: string | Error): void;
}

declare module "node:child_process" {
  export function execFileSync(command: string, args?: string[], options?: any): any;
  export function execSync(command: string, options?: any): any;
  export function spawn(command: string, args?: string[], options?: any): any;
  export function fork(modulePath: string, args?: string[], options?: any): any;
}

declare function fetch(input: any, init?: any): Promise<any>;

interface String {
  replaceAll(searchValue: string | RegExp, replaceValue: string): string;
}
