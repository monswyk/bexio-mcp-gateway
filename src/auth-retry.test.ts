import { afterEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import { BexioClient } from "./bexio-client.js";

/**
 * The shared v2.0 axios instance refreshes on 401 through its interceptor. v3.0/v4.0
 * calls (bills, expenses, files, payroll) and the binary/multipart paths call axios
 * directly and must refresh too.
 */
const unauthorized = () => Object.assign(new Error("401"), { response: { status: 401, data: {} } });

function oauthClient() {
  let token = "old";
  const refresh = vi.fn(async () => {
    token = "new";
  });
  return { refresh, client: new BexioClient({ getToken: async () => token, onUnauthorized: refresh } as never) };
}

/** Answers the first call with 401, later ones with `data`; records the tokens sent. */
function failOnce(data: unknown) {
  const auth: string[] = [];
  return {
    auth,
    answer: async (cfg: unknown) => {
      auth.push(String((cfg as { headers: Record<string, string> }).headers.Authorization));
      if (auth.length === 1) throw unauthorized();
      return { data };
    },
  };
}

describe("refresh on 401 outside the shared axios instance", () => {
  afterEach(() => vi.restoreAllMocks());

  it("a v4.0 call refreshes once and retries with the new token", async () => {
    const { client, refresh } = oauthClient();
    const { auth, answer } = failOnce({ id: "bill-1" });
    vi.spyOn(axios, "request").mockImplementation(answer as never);
    await expect(client.getBill("bill-1")).resolves.toEqual({ id: "bill-1" });
    expect(auth).toEqual(["Bearer old", "Bearer new"]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("a download refreshes and retries", async () => {
    const { client } = oauthClient();
    const { auth, answer } = failOnce(Buffer.from("pdf"));
    vi.spyOn(axios, "get").mockImplementation(((_url: string, cfg: unknown) => answer(cfg)) as never);
    expect((await client.downloadFile(7, 100)).toString()).toBe("pdf");
    expect(auth).toEqual(["Bearer old", "Bearer new"]);
  });

  it("an upload is retried with a fresh form body", async () => {
    const { client } = oauthClient();
    const { auth, answer } = failOnce([{ id: 1 }]);
    const forms: unknown[] = [];
    vi.spyOn(axios, "post").mockImplementation(((_url: string, form: unknown, cfg: unknown) => {
      forms.push(form);
      return answer(cfg);
    }) as never);
    await client.uploadFile({ name: "a.pdf", content_base64: "eA==", content_type: "application/pdf" });
    expect(auth).toEqual(["Bearer old", "Bearer new"]);
    expect(forms[0]).not.toBe(forms[1]);
  });

  it("gives up after one retry", async () => {
    const { client, refresh } = oauthClient();
    const spy = vi.spyOn(axios, "request").mockRejectedValue(unauthorized());
    await expect(client.getBill("bill-1")).rejects.toThrow();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("without OAuth a 401 is not retried", async () => {
    const client = new BexioClient({ apiToken: "t" } as never);
    const spy = vi.spyOn(axios, "request").mockRejectedValue(unauthorized());
    await expect(client.getBill("bill-1")).rejects.toThrow();
    expect(spy).toHaveBeenCalledTimes(1);
  });
});
