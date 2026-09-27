import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const manifest = JSON.parse(readFileSync(fileURLToPath(new URL("../manifest.json", import.meta.url)), "utf-8"));

describe("manifest.json", () => {
  it("stores tokens as sensitive (OS keychain, not plain-text config)", () => {
    expect(manifest.user_config.api_token.sensitive).toBe(true);
    expect(manifest.user_config.additional_tokens.sensitive).toBe(true);
  });
});
