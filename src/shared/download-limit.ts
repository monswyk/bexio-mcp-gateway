/**
 * Size limit for download_file. Up to the limit the content is returned as base64;
 * above it the tool fails. A path on the gateway host is never returned: MCP clients
 * run on other machines and cannot read it.
 */
import { McpError } from "./errors.js";

/** Default limit in bytes of the raw file, before base64. Override with BEXIO_DOWNLOAD_MAX_BYTES. */
export const DEFAULT_DOWNLOAD_MAX_BYTES = 25_000_000;

/** Read the configured limit; anything but a positive integer falls back to the default. */
export function resolveDownloadMaxBytes(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env["BEXIO_DOWNLOAD_MAX_BYTES"]);
  return Number.isSafeInteger(n) && n > 0 ? n : DEFAULT_DOWNLOAD_MAX_BYTES;
}

/** `sizeBytes` is omitted when Bexio did not report the size and the download was cut off. */
export function fileTooLarge(maxBytes: number, sizeBytes?: number): McpError {
  // Size rounds up and limit rounds down, so the message never reads "25 MB > limit 25 MB".
  const limit = formatBytes(maxBytes, Math.floor);
  const comparison =
    sizeBytes === undefined ? `more than the limit of ${limit}` : `${formatBytes(sizeBytes, Math.ceil)} > limit ${limit}`;
  return new McpError("FILE_TOO_LARGE", `File too large for download_file: ${comparison}`, {
    size_bytes: sizeBytes,
    max_bytes: maxBytes,
  });
}

function formatBytes(bytes: number, round: (n: number) => number): string {
  if (bytes < 1_000) return `${bytes} bytes`;
  const [unit, divisor] = bytes < 1_000_000 ? ["KB", 1_000] : ["MB", 1_000_000];
  return `${round(bytes / (divisor / 10)) / 10} ${unit}`;
}
