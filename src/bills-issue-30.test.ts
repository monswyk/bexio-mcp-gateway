import { describe, it, expect } from "vitest";
import { toolDefinitions } from "./tools/purchase/definitions.js";

/**
 * Issue #30: LLM clients send only the fields an inputSchema lists. create_bill passed
 * unlisted fields through, but never listed four that bexio's POST /4.0/purchase/bills
 * takes, so a USD bill failed (no exchange rate) and receipts were booked without the
 * PDF or the supplier's invoice number.
 */
describe("issue #30: bills", () => {
  it("create_bill advertises vendor_ref, exchange_rate, base_currency_amount, attachment_ids", () => {
    const def = toolDefinitions.find((t) => t.name === "create_bill");
    const props = (def?.inputSchema.properties?.bill_data as { properties: Record<string, unknown> }).properties;
    for (const field of ["vendor_ref", "exchange_rate", "base_currency_amount", "attachment_ids"]) {
      expect(props).toHaveProperty(field);
    }
    expect(props.attachment_ids).toMatchObject({ type: "array", items: { type: "string" } });
  });
});
