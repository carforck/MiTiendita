import { describe, expect, it } from "vitest";
import { paymentDetail, TRANSFER_CHANNELS } from "./payments";

const transfer = { kind: "other" as const, channels: TRANSFER_CHANNELS, asksReference: true };
const datafono = { kind: "other" as const, channels: null, asksReference: true };
const cash = { kind: "cash" as const, channels: null, asksReference: false };

describe("detalle del pago (canal y referencia)", () => {
  it("transferencia exige canal válido", () => {
    expect(paymentDetail(transfer, null).ok).toBe(false);
    expect(paymentDetail(transfer, "Banco X").ok).toBe(false);
    expect(paymentDetail(transfer, "Nequi")).toEqual({ ok: true, channel: "Nequi", reference: null });
  });
  it("referencia opcional, limpia y acotada", () => {
    expect(paymentDetail(transfer, "Daviplata", "  M12  345 ")).toEqual({ ok: true, channel: "Daviplata", reference: "M12 345" });
    expect(paymentDetail(transfer, "Nequi", "x".repeat(41)).ok).toBe(false);
    expect(paymentDetail(transfer, "Nequi", "<script>").ok).toBe(false);
  });
  it("datáfono: sin canal, con aprobación", () => {
    expect(paymentDetail(datafono, "Nequi", "APROB 0912")).toEqual({ ok: true, channel: null, reference: "APROB 0912" });
  });
  it("efectivo no guarda detalle", () => {
    expect(paymentDetail(cash, "Nequi", "123")).toEqual({ ok: true, channel: null, reference: null });
  });
});
