import { describe, it } from "node:test";
import * as assert from "assert";
import { hash12, generateMutantId, generateStoreKey } from "../src/ids.js";

describe("ids", () => {
  it("hash12 returns 12-char hex string", () => {
    const h1 = hash12("test input");
    assert.strictEqual(typeof h1, "string");
    assert.strictEqual(h1.length, 12);
    assert.match(h1, /^[0-9a-f]{12}$/);
  });

  it("hash12 is deterministic", () => {
    assert.strictEqual(hash12("hello"), hash12("hello"));
    assert.notStrictEqual(hash12("hello"), hash12("world"));
  });

  it("generateMutantId generates consistent 12-char mutant ID", () => {
    const id1 = generateMutantId("src/range.ts", "EqualityOperator", 14, 20, "<=");
    const id2 = generateMutantId("src/range.ts", "EqualityOperator", 14, 20, "<=");
    assert.strictEqual(id1.length, 12);
    assert.strictEqual(id1, id2);
  });

  it("generateMutantId changes when any field changes", () => {
    const id1 = generateMutantId("src/range.ts", "EqualityOperator", 14, 20, "<=");
    const id2 = generateMutantId("src/range.ts", "EqualityOperator", 14, 20, "<");
    assert.notStrictEqual(id1, id2);
  });

  it("generateStoreKey produces mutantId:srcHash12:testHash12 format", () => {
    const mutantId = "a7c03e91d2f4";
    const srcContent = "const x = 1;";
    const testContent = "describe('test', () => {});";
    const key = generateStoreKey(mutantId, srcContent, testContent);

    const parts = key.split(":");
    assert.strictEqual(parts.length, 3);
    assert.strictEqual(parts[0], mutantId);
    assert.strictEqual(parts[1].length, 12);
    assert.strictEqual(parts[2].length, 12);
  });
});
