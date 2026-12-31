import { afterEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import { BexioClient } from "./bexio-client.js";

describe("upload_file", () => {
  afterEach(() => vi.restoreAllMocks());

  it("sends exactly Accept: application/json (bexio answers 415 to axios' default)", async () => {
    const post = vi.spyOn(axios, "post").mockResolvedValue({ data: [{ id: 1 }] });
    const client = new BexioClient({ apiToken: "test" } as never);
    await client.uploadFile({ name: "r.pdf", content_base64: "JVBERg==", content_type: "application/pdf" });
    expect(post).toHaveBeenCalledWith(
      "https://api.bexio.com/3.0/files",
      expect.anything(),
      expect.objectContaining({ headers: expect.objectContaining({ Accept: "application/json" }) })
    );
  });
});
