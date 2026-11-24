/**
 * download_file end to end: MCP client -> Streamable HTTP gateway -> fake Bexio API.
 * Requests to api.bexio.com are redirected to a local server; real Bexio is never called.
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import axios from "axios";
import type { FastifyInstance } from "fastify";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { ConnectionManager } from "../auth/bexio-oidc.js";
import { ClientRegistry, generateClientKey, hashClientKey } from "../auth/client-config.js";
import { parseEncryptionKey } from "../auth/crypto.js";
import { ConnectionStore } from "../auth/token-store.js";
import { createGatewayServer } from "./streamable-http.js";

const LIMIT = 25_000_000;
const MARKER = "\n\n--- RESPONSE COMPLETE ---";

interface FakeFile {
  bytes: Buffer;
  /** What GET /files/{id} answers; undefined makes that endpoint fail. */
  meta?: Record<string, unknown>;
}

const files = new Map<number, FakeFile>();
let downloads = 0;
let uploadedBytes = 0;
let bexioApi: http.Server;
let gateway: FastifyInstance;
let client: Client;
let dir: string;
let interceptor: number;

beforeAll(async () => {
  bexioApi = http.createServer((req, res) => {
    if (req.method === "POST" && req.url === "/3.0/files") {
      req.on("data", (chunk: Buffer) => (uploadedBytes += chunk.length));
      req.on("end", () => res.setHeader("Content-Type", "application/json").end('[{"id":8}]'));
      return;
    }
    const match = /^\/3\.0\/files\/(\d+)(\/download)?$/.exec(req.url ?? "");
    const file = match ? files.get(Number(match[1])) : undefined;
    if (file && match![2]) {
      downloads++;
      res.setHeader("Content-Type", "application/octet-stream");
      res.end(file.bytes);
      return;
    }
    res.setHeader("Content-Type", "application/json");
    if (!file?.meta) {
      res.statusCode = file ? 500 : 404;
      res.end(JSON.stringify({ message: file ? "metadata broken" : "not found" }));
      return;
    }
    res.end(JSON.stringify(file.meta));
  });
  await new Promise<void>((resolve) => bexioApi.listen(0, "127.0.0.1", resolve));
  const apiOrigin = `http://127.0.0.1:${(bexioApi.address() as AddressInfo).port}`;
  interceptor = axios.interceptors.request.use((config) => {
    config.url = config.url!.replace("https://api.bexio.com", apiOrigin);
    if (!config.url.startsWith(apiOrigin)) throw new Error(`Unexpected request to ${config.url}`);
    return config;
  });

  dir = fs.mkdtempSync(path.join(os.tmpdir(), "bmg-dl-"));
  const store = new ConnectionStore(path.join(dir, "connections.enc"), parseEncryptionKey("d".repeat(64)));
  store.upsert({
    label: "backoffice",
    accessToken: "at",
    refreshToken: "rt",
    accessTokenExpiresAt: Date.now() + 3_600_000,
    connectedAt: Date.now(),
    lastRefreshAt: Date.now(),
    status: "active",
  });
  const key = generateClientKey();
  const clientsFile = path.join(dir, "clients.json");
  fs.writeFileSync(clientsFile, JSON.stringify({ c: { keyHash: hashClientKey(key), connection: "backoffice" } }));
  gateway = await createGatewayServer({
    host: "127.0.0.1",
    port: 0,
    publicBaseUrl: "https://gw.example.test",
    adminKey: "admin-key-0123456789",
    connections: new ConnectionManager({
      store,
      bexioBaseUrl: `${apiOrigin}/2.0`,
      oidc: {
        clientId: "id",
        clientSecret: "secret",
        issuer: "https://auth.example.test/realms/bexio",
        redirectUri: "https://gw.example.test/oauth/callback",
        scopes: ["openid", "offline_access"],
      },
      fetchImpl: (async () => {
        throw new Error("no token request expected");
      }) as unknown as typeof fetch,
    }),
    clients: new ClientRegistry(clientsFile),
    sessionTtlMs: 60_000,
  });
  client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(
    new StreamableHTTPClientTransport(
      new URL(`http://127.0.0.1:${(gateway.server.address() as AddressInfo).port}/mcp`),
      { requestInit: { headers: { Authorization: `Bearer ${key}` } } }
    )
  );
});

afterAll(async () => {
  await client?.close();
  await gateway?.close();
  await new Promise<void>((resolve) => bexioApi.close(() => resolve()));
  axios.interceptors.request.eject(interceptor);
  fs.rmSync(dir, { recursive: true, force: true });
});

afterEach(() => {
  vi.unstubAllEnvs();
  files.clear();
  downloads = 0;
});

function addFile(size: number, meta?: Record<string, unknown> | null): Buffer {
  const bytes = randomBytes(size);
  files.set(7, {
    bytes,
    meta: meta === null ? undefined : { name: "receipt.pdf", mime_type: "application/pdf", size_in_bytes: size, ...meta },
  });
  return bytes;
}

async function download(args: Record<string, unknown> = {}) {
  const result = await client.callTool({ name: "download_file", arguments: { file_id: 7, ...args } });
  const text = (result.content as Array<{ text: string }>)[0]!.text;
  expect(text.endsWith(MARKER)).toBe(true);
  return { isError: result.isError === true, text: text.slice(0, -MARKER.length) };
}

function expectContent(result: { isError: boolean; text: string }, original: Buffer) {
  expect(result.isError).toBe(false);
  const { data } = JSON.parse(result.text) as { data: Record<string, unknown> };
  // Buffer.equals instead of toEqual: a failing diff of 25 MB would hang the reporter.
  expect(Buffer.from(String(data["content_base64"]), "base64").equals(original)).toBe(true);
  expect(data).not.toHaveProperty("file_path");
  expect({ ...data, content_base64: "" }).toMatchObject({
    file_id: 7,
    filename: "receipt.pdf",
    content_type: "application/pdf",
    size_bytes: original.length,
  });
  expect(JSON.stringify({ ...data, content_base64: "" })).not.toContain(os.tmpdir());
}

describe("upload_file through the gateway", () => {
  it("accepts a file of 18 MB", async () => {
    const content_base64 = randomBytes(18_000_000).toString("base64");
    const result = await client.callTool({
      name: "upload_file",
      arguments: { name: "scan.pdf", content_base64, content_type: "application/pdf" },
    });
    expect(result.isError).toBeFalsy();
    expect(uploadedBytes).toBeGreaterThan(18_000_000);
  });
});

describe("download_file through the gateway", () => {
  it.each([
    ["1 KB", 1_000],
    ["10 MB", 10_000_000],
    ["25 MB, exactly the default limit", LIMIT],
  ])("returns a file of %s as byte-identical base64", async (_label, size) => {
    const original = addFile(size);
    expectContent(await download(), original);
  });

  it("answers an MCP error with size and limit above the limit, without downloading", async () => {
    addFile(LIMIT + 1);
    const { isError, text } = await download();
    expect(isError).toBe(true);
    expect(text).toContain("File too large for download_file: 25.1 MB > limit 25 MB");
    expect(text).not.toContain("file_path");
    expect(text).not.toContain(os.tmpdir());
    expect(downloads).toBe(0);
  });

  it("enforces the limit when Bexio's metadata is unavailable", async () => {
    vi.stubEnv("BEXIO_DOWNLOAD_MAX_BYTES", "1000");
    addFile(1_001, null);
    const { isError, text } = await download();
    expect(isError).toBe(true);
    expect(text).toContain("File too large for download_file: more than the limit of 1 KB");
  });

  it("follows BEXIO_DOWNLOAD_MAX_BYTES", async () => {
    const original = addFile(2_000);
    vi.stubEnv("BEXIO_DOWNLOAD_MAX_BYTES", "1999");
    const rejected = await download();
    expect(rejected.isError).toBe(true);
    expect(rejected.text).toContain("2 KB > limit 1.9 KB");
    vi.stubEnv("BEXIO_DOWNLOAD_MAX_BYTES", "2000");
    expectContent(await download(), original);
  });

  it("does not write to the gateway host, even when output_path is sent", async () => {
    const original = addFile(100_000);
    const target = path.join(dir, "out.pdf");
    expectContent(await download({ output_path: target }), original);
    expect(fs.existsSync(target)).toBe(false);
  });

  it("reports a missing file as a Bexio error, not as too large", async () => {
    const { isError, text } = await download();
    expect(isError).toBe(true);
    expect(text).toContain("404");
    expect(text).not.toContain("too large");
  });
});
