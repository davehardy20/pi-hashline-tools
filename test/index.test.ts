import * as fs from "node:fs";
import { describe, expect, it } from "vitest";
import hashlineToolsExtension from "../src/index.js";

describe("pi-hashline-tools", () => {
  it("declares the pi-package keyword and extension manifest", () => {
    const packageJson = JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as {
      keywords?: string[];
      pi?: { extensions?: string[] };
    };

    expect(packageJson.keywords).toContain("pi-package");
    expect(packageJson.pi?.extensions).toEqual(["./src/index.ts"]);
  });

  it("registers commands and tools", () => {
    const registered = {
      commands: [] as string[],
      tools: [] as string[],
    };

    const mockPi = {
      registerCommand: (name: string) => registered.commands.push(name),
      registerTool: (def: { name: string }) =>
        registered.tools.push(def.name),
      sendMessage: () => undefined,
    };

    hashlineToolsExtension(mockPi as never);

    expect(registered.commands).toContain("hashline-status");
    expect(registered.tools).toContain("read_hashed");
    expect(registered.tools).toContain("hashline_edit");
  });

  it("has correct peer dependencies for its import surface", () => {
    const packageJson = JSON.parse(
      fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as {
      peerDependencies?: Record<string, string>;
    };

    expect(packageJson.peerDependencies).toHaveProperty(
      "@earendil-works/pi-coding-agent",
    );
    expect(packageJson.peerDependencies).toHaveProperty(
      "@earendil-works/pi-ai",
    );
    expect(packageJson.peerDependencies).toHaveProperty("typebox");
  });
});
