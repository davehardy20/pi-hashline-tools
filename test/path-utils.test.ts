import { describe, expect, it } from "vitest";
import {
  normalizePath,
  pathsEqual,
  expandTilde,
  resolveCommandPath,
  normalizeAndSortPaths,
} from "../src/path-utils.js";

describe("path-utils", () => {
  describe("normalizePath", () => {
    it("normalizes a simple path", () => {
      expect(normalizePath("foo/bar/baz")).toBe("foo/bar/baz");
    });

    it("resolves . segments", () => {
      expect(normalizePath("foo/./bar")).toBe("foo/bar");
    });

    it("resolves .. segments", () => {
      expect(normalizePath("foo/bar/../baz")).toBe("foo/baz");
    });

    it("converts backslashes to forward slashes", () => {
      expect(normalizePath("foo\\bar\\baz")).toBe("foo/bar/baz");
    });

    it("collapses multiple slashes", () => {
      expect(normalizePath("foo//bar")).toBe("foo/bar");
    });

    it("strips trailing slashes", () => {
      expect(normalizePath("foo/bar/")).toBe("foo/bar");
    });

    it("preserves root slash", () => {
      expect(normalizePath("/")).toBe("/");
    });
  });

  describe("pathsEqual", () => {
    it("considers identical paths equal", () => {
      expect(pathsEqual("foo/bar", "foo/bar")).toBe(true);
    });

    it("considers different paths unequal", () => {
      expect(pathsEqual("foo/bar", "foo/baz")).toBe(false);
    });
  });

  describe("expandTilde", () => {
    it("expands ~ to home dir", () => {
      const result = expandTilde("~");
      expect(result).not.toBe("~");
      expect(result.length).toBeGreaterThan(0);
    });

    it("expands ~/ to home dir prefix", () => {
      const result = expandTilde("~/foo");
      expect(result).not.toContain("~");
      expect(result.endsWith("/foo")).toBe(true);
    });

    it("passes through non-tilde paths", () => {
      expect(expandTilde("/absolute/path")).toBe("/absolute/path");
    });
  });

  describe("resolveCommandPath", () => {
    it("resolves a relative path", () => {
      const result = resolveCommandPath("foo.txt", "/cwd");
      expect(result).toContain("foo.txt");
    });

    it("returns null for empty input", () => {
      expect(resolveCommandPath("", "/cwd")).toBeNull();
      expect(resolveCommandPath("  ", "/cwd")).toBeNull();
    });

    it("strips outer quotes", () => {
      const result = resolveCommandPath('"foo.txt"', "/cwd");
      expect(result).toContain("foo.txt");
    });
  });

  describe("normalizeAndSortPaths", () => {
    it("deduplicates and sorts paths", () => {
      const result = normalizeAndSortPaths(["foo/b", "foo/a", "foo/b"]);
      expect(result).toEqual(["foo/a", "foo/b"]);
    });
  });
});
