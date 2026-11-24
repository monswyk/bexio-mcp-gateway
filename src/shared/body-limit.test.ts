import { describe, expect, it } from "vitest";
import { DEFAULT_HTTP_BODY_LIMIT, resolveHttpBodyLimit } from "./body-limit.js";

describe("resolveHttpBodyLimit", () => {
  it("defaults to 25 MiB", () => {
    expect(resolveHttpBodyLimit({})).toBe(26_214_400);
  });
  it("reads BEXIO_HTTP_BODY_LIMIT", () => {
    expect(resolveHttpBodyLimit({ BEXIO_HTTP_BODY_LIMIT: "1000" })).toBe(1000);
  });
  it.each(["", "0", "-1", "25MB"])("falls back to the default for %j", (value) => {
    expect(resolveHttpBodyLimit({ BEXIO_HTTP_BODY_LIMIT: value })).toBe(DEFAULT_HTTP_BODY_LIMIT);
  });
});
