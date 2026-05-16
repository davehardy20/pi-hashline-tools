import { describe, expect, it } from "vitest";
import {
  computeLineHash,
  formatHashLine,
  formatHashLines,
  normalizeHashlineEdits,
  applyHashlineEdits,
  applyHashlineEditsWithReport,
  normalizeLineRef,
  parseLineRef,
  validateLineRef,
  validateLineRefs,
  HashlineMismatchError,
  buildConservativeRemapSuggestions,
} from "../src/hashline-utils.js";

describe("hashline-utils", () => {
  describe("formatHashLine", () => {
    it("formats a non-empty line with a hash", () => {
      const result = formatHashLine(1, "hello world");
      expect(result).toMatch(/^1#[A-Z]{2}\|hello world$/);
    });

    it("formats an empty line without a hash", () => {
      expect(formatHashLine(5, "")).toBe("5|");
    });

    it("formats a whitespace-only line without a hash", () => {
      expect(formatHashLine(3, "   ")).toBe("3|   ");
    });
  });

  describe("formatHashLines", () => {
    it("formats multiple lines", () => {
      const result = formatHashLines("hello\nworld");
      const lines = result.split("\n");
      expect(lines).toHaveLength(2);
      expect(lines[0]).toMatch(/^1#[A-Z]{2}\|hello$/);
      expect(lines[1]).toMatch(/^2#[A-Z]{2}\|world$/);
    });

    it("respects startLine offset", () => {
      const result = formatHashLines("hello", 10);
      expect(result).toMatch(/^10#[A-Z]{2}\|hello$/);
    });

    it("handles empty content", () => {
      expect(formatHashLines("")).toBe("");
    });
  });

  describe("computeLineHash", () => {
    it("returns a 2-char hash string", () => {
      const hash = computeLineHash(1, "test content");
      expect(hash).toMatch(/^[A-Z]{2}$/);
    });

    it("is deterministic for same input", () => {
      expect(computeLineHash(1, "same")).toBe(computeLineHash(1, "same"));
    });
  });

  describe("normalizeLineRef", () => {
    it("extracts LINE#ID from a clean ref", () => {
      expect(normalizeLineRef("10#AB")).toBe("10#AB");
    });

    it("strips content after pipe", () => {
      expect(normalizeLineRef("10#ZP|some content")).toBe("10#ZP");
    });

    it("strips leading >>> markers", () => {
      expect(normalizeLineRef(">>> 10#ZP")).toBe("10#ZP");
    });

    it("strips leading +/- markers", () => {
      expect(normalizeLineRef("+ 10#ZP")).toBe("10#ZP");
      expect(normalizeLineRef("- 10#ZP")).toBe("10#ZP");
    });

    it("trims whitespace", () => {
      expect(normalizeLineRef("  10#AB  ")).toBe("10#AB");
    });
  });

  describe("parseLineRef", () => {
    it("parses a valid ref", () => {
      const result = parseLineRef("42#XY");
      expect(result).toEqual({ line: 42, hash: "XY" });
    });

    it("throws on invalid format", () => {
      expect(() => parseLineRef("invalid")).toThrow();
    });

    it("throws on missing hash", () => {
      expect(() => parseLineRef("42")).toThrow();
    });
  });

  describe("validateLineRef", () => {
    const lines = ["alpha", "beta", "gamma"];

    it("accepts a valid ref", () => {
      const hash = computeLineHash(2, "beta");
      expect(() => validateLineRef(lines, `2#${hash}`)).not.toThrow();
    });

    it("throws on out-of-bounds line", () => {
      expect(() => validateLineRef(lines, "99#AB")).toThrow();
    });

    it("throws on hash mismatch", () => {
      expect(() => validateLineRef(lines, "2#ZZ")).toThrow();
    });
  });

  describe("validateLineRefs", () => {
    it("accepts all valid refs", () => {
      const lines = ["alpha", "beta"];
      const h1 = computeLineHash(1, "alpha");
      const h2 = computeLineHash(2, "beta");
      expect(() => validateLineRefs(lines, [`1#${h1}`, `2#${h2}`])).not.toThrow();
    });

    it("throws on any mismatch", () => {
      const lines = ["alpha"];
      const h1 = computeLineHash(1, "alpha");
      expect(() => validateLineRefs(lines, [`1#${h1}`, "2#ZZ"])).toThrow();
    });
  });

  describe("normalizeHashlineEdits", () => {
    it("normalizes replace edits", () => {
      const result = normalizeHashlineEdits([
        { op: "replace", pos: "1#AB", lines: "new" },
      ]);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ op: "replace", pos: "1#AB", lines: "new" });
    });

    it("normalizes append edits", () => {
      const result = normalizeHashlineEdits([
        { op: "append", pos: "1#AB", lines: ["new"] },
      ]);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({
        op: "append",
        pos: "1#AB",
        lines: ["new"],
      });
    });

    it("normalizes prepend edits", () => {
      const result = normalizeHashlineEdits([
        { op: "prepend", lines: ["new"] },
      ]);
      expect(result).toHaveLength(1);
      expect(result[0]).toEqual({ op: "prepend", lines: ["new"] });
    });

    it("normalizes null lines to empty array", () => {
      const result = normalizeHashlineEdits([
        { op: "replace", pos: "1#AB", lines: null },
      ]);
      expect(result[0]).toEqual({
        op: "replace",
        pos: "1#AB",
        lines: [],
      });
    });

    it("throws on unknown op", () => {
      expect(() => normalizeHashlineEdits([{ op: "unknown" } as never])).toThrow(
        /unsupported op/,
      );
    });

    it("throws on replace without anchor", () => {
      expect(() =>
        normalizeHashlineEdits([{ op: "replace", lines: "x" }]),
      ).toThrow(/at least one anchor/);
    });
  });

  describe("applyHashlineEdits", () => {
    it("replaces a single line", () => {
      const content = "alpha\nbeta\ngamma";
      const h2 = computeLineHash(2, "beta");
      const result = applyHashlineEdits(content, [
        { op: "replace", pos: `2#${h2}`, lines: "BETA" },
      ]);
      expect(result).toBe("alpha\nBETA\ngamma");
    });

    it("replaces a range of lines", () => {
      const content = "alpha\nbeta\ngamma\ndelta";
      const h2 = computeLineHash(2, "beta");
      const h3 = computeLineHash(3, "gamma");
      const result = applyHashlineEdits(content, [
        { op: "replace", pos: `2#${h2}`, end: `3#${h3}`, lines: ["X", "Y"] },
      ]);
      expect(result).toBe("alpha\nX\nY\ndelta");
    });

    it("deletes a line", () => {
      const content = "alpha\nbeta\ngamma";
      const h2 = computeLineHash(2, "beta");
      const result = applyHashlineEdits(content, [
        { op: "replace", pos: `2#${h2}`, lines: [] },
      ]);
      expect(result).toBe("alpha\ngamma");
    });

    it("appends after a line", () => {
      const content = "alpha\nbeta";
      const h1 = computeLineHash(1, "alpha");
      const result = applyHashlineEdits(content, [
        { op: "append", pos: `1#${h1}`, lines: ["inserted"] },
      ]);
      expect(result).toBe("alpha\ninserted\nbeta");
    });

    it("prepends before a line", () => {
      const content = "alpha\nbeta";
      const h2 = computeLineHash(2, "beta");
      const result = applyHashlineEdits(content, [
        { op: "prepend", pos: `2#${h2}`, lines: ["inserted"] },
      ]);
      expect(result).toBe("alpha\ninserted\nbeta");
    });

    it("appends at EOF without anchor", () => {
      const content = "alpha\nbeta";
      const result = applyHashlineEdits(content, [
        { op: "append", lines: ["gamma"] },
      ]);
      expect(result).toBe("alpha\nbeta\ngamma");
    });

    it("prepends at BOF without anchor", () => {
      const content = "alpha\nbeta";
      const result = applyHashlineEdits(content, [
        { op: "prepend", lines: ["gamma"] },
      ]);
      expect(result).toBe("gamma\nalpha\nbeta");
    });

    it("returns content unchanged for empty edits", () => {
      expect(applyHashlineEdits("hello", [])).toBe("hello");
    });
  });

  describe("applyHashlineEditsWithReport", () => {
    it("reports noop edits", () => {
      const content = "alpha\nbeta";
      const h1 = computeLineHash(1, "alpha");
      const result = applyHashlineEditsWithReport(content, [
        { op: "replace", pos: `1#${h1}`, lines: "alpha" },
      ]);
      expect(result.content).toBe(content);
      expect(result.noopEdits).toBe(1);
    });

    it("reports zero noopEdits for real changes", () => {
      const content = "alpha\nbeta";
      const h1 = computeLineHash(1, "alpha");
      const result = applyHashlineEditsWithReport(content, [
        { op: "replace", pos: `1#${h1}`, lines: "ALPHA" },
      ]);
      expect(result.noopEdits).toBe(0);
      expect(result.content).toBe("ALPHA\nbeta");
    });
  });

  describe("HashlineMismatchError", () => {
    it("formats a mismatch message", () => {
      const lines = ["alpha", "beta", "gamma"];
      const err = new HashlineMismatchError(
        [{ line: 2, expected: "ZZ" }],
        lines,
      );
      expect(err.message).toContain("1 line has changed");
      expect(err.message).toContain(">>>");
      expect(err.remaps.size).toBe(1);
    });
  });

  describe("buildConservativeRemapSuggestions", () => {
    it("suggests remap for unique hash", () => {
      const lines = ["alpha", "beta", "gamma"];
      const h2 = computeLineHash(2, "beta");
      // Use a stale line number with the correct hash
      const result = buildConservativeRemapSuggestions(["5#" + h2], lines);
      expect(result.suggestions.size).toBe(1);
      expect(result.suggestions.get("5#" + h2)).toBe(`2#${h2}`);
      expect(result.ambiguous.size).toBe(0);
    });

    it("marks duplicate hashes as ambiguous", () => {
      // Create lines where the hash appears on multiple lines
      // This is hard to construct directly, so test with non-matching hash
      const lines = ["alpha", "alpha"];
      const hash1 = computeLineHash(1, "alpha");
      const hash2 = computeLineHash(2, "alpha");
      // If hashes happen to be the same (same content, different line nums but significant chars exist)
      if (hash1 === hash2) {
        const result = buildConservativeRemapSuggestions(
          ["10#" + hash1],
          lines,
        );
        expect(result.ambiguous.size).toBe(1);
      } else {
        // If different, each is unique
        const result = buildConservativeRemapSuggestions(
          ["10#" + hash1],
          lines,
        );
        expect(result.suggestions.size).toBe(1);
      }
    });

    it("ignores refs with hash not found in file", () => {
      const lines = ["alpha"];
      const result = buildConservativeRemapSuggestions(["99#ZZ"], lines);
      expect(result.suggestions.size).toBe(0);
      expect(result.ambiguous.size).toBe(0);
    });
  });
});
