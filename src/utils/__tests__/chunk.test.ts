import { describe, expect, it } from "vitest";
import { chunk } from "../chunk";

describe("chunk", () => {
  it("splits an array into chunks of the given size", () => {
    expect(chunk([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]]);
  });

  it("returns a single chunk when the array fits exactly", () => {
    expect(chunk([1, 2, 3], 3)).toEqual([[1, 2, 3]]);
  });

  it("returns a single chunk when size is larger than the array", () => {
    expect(chunk([1, 2], 10)).toEqual([[1, 2]]);
  });

  it("returns an empty array for an empty input", () => {
    expect(chunk([], 5)).toEqual([]);
  });

  it("handles size = 1", () => {
    expect(chunk(["a", "b", "c"], 1)).toEqual([["a"], ["b"], ["c"]]);
  });

  it("produces 3 chunks for 230 items at size 100 (100 / 100 / 30)", () => {
    const ids = Array.from({ length: 230 }, (_, i) => i);
    const result = chunk(ids, 100);
    expect(result).toHaveLength(3);
    expect(result[0]).toHaveLength(100);
    expect(result[1]).toHaveLength(100);
    expect(result[2]).toHaveLength(30);
  });

  it("throws for size 0", () => {
    expect(() => chunk([1], 0)).toThrow(RangeError);
  });

  it("throws for negative size", () => {
    expect(() => chunk([1], -1)).toThrow(RangeError);
  });

  it("throws for non-integer size", () => {
    expect(() => chunk([1], 1.5)).toThrow(RangeError);
  });
});
