import { describe, expect, it } from "vitest";
import { DEFAULT_DOWNLOAD_MAX_BYTES, fileTooLarge, resolveDownloadMaxBytes } from "./download-limit.js";

describe("resolveDownloadMaxBytes", () => {
  it("defaults to 25 MB", () => {
    expect(DEFAULT_DOWNLOAD_MAX_BYTES).toBe(25_000_000);
    expect(resolveDownloadMaxBytes({})).toBe(25_000_000);
  });

  it("reads BEXIO_DOWNLOAD_MAX_BYTES", () => {
    expect(resolveDownloadMaxBytes({ BEXIO_DOWNLOAD_MAX_BYTES: "1000" })).toBe(1000);
  });

  // docker-compose.yml passes an empty string when the variable is not set in .env.
  it.each(["", " ", "0", "-1", "25MB", "1.5"])("falls back to the default for %j", (value) => {
    expect(resolveDownloadMaxBytes({ BEXIO_DOWNLOAD_MAX_BYTES: value })).toBe(25_000_000);
  });
});

describe("fileTooLarge", () => {
  it("names the file size and the limit", () => {
    const error = fileTooLarge(25_000_000, 31_200_000);
    expect(error.message).toBe("File too large for download_file: 31.2 MB > limit 25 MB");
    expect(error.toJSON()).toMatchObject({
      code: "FILE_TOO_LARGE",
      details: { size_bytes: 31_200_000, max_bytes: 25_000_000 },
    });
  });

  it("never shows a size equal to the limit", () => {
    expect(fileTooLarge(25_000_000, 25_000_001).message).toContain("25.1 MB > limit 25 MB");
  });

  it("uses smaller units for small limits", () => {
    expect(fileTooLarge(1000, 1500).message).toContain("1.5 KB > limit 1 KB");
    expect(fileTooLarge(10, 11).message).toContain("11 bytes > limit 10 bytes");
  });

  it("still names the limit when the size is unknown", () => {
    expect(fileTooLarge(25_000_000).message).toBe("File too large for download_file: more than the limit of 25 MB");
  });
});
