import { describe, expect, it } from "vitest";
import { formatTyping, toCents } from "./money";

describe("formatTyping (miles al digitar)", () => {
  it.each([
    ["", ""], ["5", "5"], ["12500", "12.500"], ["1234567", "1.234.567"], ["0012", "12"],
    ["12.500", "12.500"], ["1.2.3.4", "1.234"], ["1234,5", "1.234,5"], ["1234,567", "1.234,56"],
    [",5", "0,5"], ["12,", "12,"], ["1,2,3", "1,23"], ["$ 50.000", "50.000"], ["abc", ""],
  ])("%s → %s", (raw, out) => expect(formatTyping(raw)).toBe(out));

  it("lo formateado vuelve a leerse igual con toCents", () => {
    for (const raw of ["7", "12500", "100000", "1234567,5", "0,5", "999999999,99"]) {
      const f = formatTyping(raw);
      const digits = raw.replace(",", ".");
      expect(toCents(f)).toBe(Math.round(Number(digits) * 100));
    }
  });

  it("sin decimales cuando se pide", () => expect(formatTyping("1234,5", 0)).toBe("1.234"));
});
