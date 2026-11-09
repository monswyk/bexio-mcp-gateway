import { describe, it, expect, afterEach, vi } from "vitest";
import axios from "axios";
import { BexioClient } from "./bexio-client.js";

describe("get_employee_payslip_pdf uses the download endpoint", () => {
  afterEach(() => vi.restoreAllMocks());

  it("requests paystub-pdf-download with Accept: application/json (bexio answers 415 to application/pdf)", async () => {
    const get = vi.spyOn(axios, "get").mockResolvedValue({ data: Buffer.from("%PDF-1.4") });
    const client = new BexioClient({ apiToken: "test" } as never);
    const result = (await client.getEmployeePayslipPdf("emp-uuid", 2025, 12)) as Record<string, unknown>;
    expect(get).toHaveBeenCalledWith(
      "https://api.bexio.com/4.0/payroll/employees/emp-uuid/paystub-pdf-download/2025/12",
      expect.objectContaining({ headers: expect.objectContaining({ Accept: "application/json" }) })
    );
    expect(result).toMatchObject({ content: Buffer.from("%PDF-1.4").toString("base64"), content_type: "application/pdf" });
  });
});
