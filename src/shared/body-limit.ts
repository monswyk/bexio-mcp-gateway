/**
 * Request body limit of both HTTP servers. upload_file sends the file as base64 in the
 * JSON body (+33%), so 25 MiB fits a file of about 18 MB. Override with
 * BEXIO_HTTP_BODY_LIMIT (bytes).
 */
export const DEFAULT_HTTP_BODY_LIMIT = 25 * 1024 * 1024;

export function resolveHttpBodyLimit(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number(env["BEXIO_HTTP_BODY_LIMIT"]);
  return Number.isSafeInteger(n) && n > 0 ? n : DEFAULT_HTTP_BODY_LIMIT;
}
