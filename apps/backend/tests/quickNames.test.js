import test from "node:test";
import assert from "node:assert/strict";
import { cleanNames, shortNameOf } from "../utils/quickNames.js";

test("names split on commas and newlines, trimmed, de-duplicated case-insensitively", () => {
  assert.deepEqual(cleanNames("Rohan Das,  aman   patel\nROHAN das\n\n,x,Kiran"), ["Rohan Das", "aman patel", "Kiran"]);
  assert.deepEqual(cleanNames(["A B", "a b", " C D "]), ["A B", "C D"]);
  assert.deepEqual(cleanNames(undefined), []);
});
test("names are capped in length and count", () => {
  assert.equal(cleanNames("x".repeat(200))[0].length, 60);
  assert.equal(cleanNames(Array.from({ length: 40 }, (_, i) => `Player ${i}`)).length, 25);
});
test("short names", () => {
  assert.equal(shortNameOf("Rising Stars XI"), "RSX");
  assert.equal(shortNameOf("Falcons"), "FALC");
  assert.equal(shortNameOf("A B C D E"), "ABCD");
});
