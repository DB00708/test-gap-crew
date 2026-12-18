declare module "@future-agi/omega-core" {
  export type JsonValue = any;
  export class FileOmegaDurableTaskJournalStore {
    constructor(filePath: string);
    list(...args: any[]): Promise<any[]>;
    save(...args: any[]): Promise<void>;
    load(...args: any[]): Promise<any>;
  }
  export class InMemoryOmegaDurableTaskJournalStore {
    constructor();
    list(...args: any[]): Promise<any[]>;
    save(...args: any[]): Promise<void>;
    load(...args: any[]): Promise<any>;
  }
  export interface OmegaDurableTaskJournalStore {
    list(...args: any[]): Promise<any[]>;
    save(...args: any[]): Promise<void>;
    load(...args: any[]): Promise<any>;
  }
  export class CommandSubagentRunner {
    constructor(options?: any);
    run(options: any): Promise<any>;
  }
  export interface SubagentRunner {
    run(options: any): Promise<any>;
  }
  export function createShellSubagentProfile(...args: any[]): any;
  export class LocalSandbox {
    constructor(...args: any[]);
  }
  export class Sandbox {
    constructor(...args: any[]);
  }
  export function runOmegaDurableTaskEpoch(options: any): Promise<any>;
}

declare module "@future-agi/omega-memory" {
  const content: any;
  export default content;
}

declare module "@future-agi/omega-sdk" {
  const content: any;
  export default content;
}

declare module "node:test" {
  export function describe(...args: any[]): any;
  export function it(...args: any[]): any;
  export function test(...args: any[]): any;
  export function beforeEach(...args: any[]): any;
  export function afterEach(...args: any[]): any;
  export function before(...args: any[]): any;
  export function after(...args: any[]): any;
  const testDefault: typeof test;
  export default testDefault;
}

declare module "node:assert" {
  function assert(value: any, message?: string | Error): void;
  namespace assert {
    function strictEqual(actual: any, expected: any, message?: string | Error): void;
    function notStrictEqual(actual: any, expected: any, message?: string | Error): void;
    function deepStrictEqual(actual: any, expected: any, message?: string | Error): void;
    function notDeepStrictEqual(actual: any, expected: any, message?: string | Error): void;
    function ok(value: any, message?: string | Error): void;
    function rejects(block: (() => Promise<any>) | Promise<any>, error?: any, message?: string | Error): Promise<void>;
    function throws(block: () => any, error?: any, message?: string | Error): void;
    function match(actual: string, regexp: RegExp, message?: string | Error): void;
    function equal(actual: any, expected: any, message?: string | Error): void;
  }
  export = assert;
}

declare module "node:child_process" {
  export * from "child_process";
}

declare var fetch: any;
