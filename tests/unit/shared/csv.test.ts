import { describe, expect, it } from "vitest";
import { csvDocument, decimalComma } from "@/shared/domain/csv";

describe("csvDocument", () => {
  it("is a BOM, ; between cells, CRLF between lines and a final newline", () => {
    expect(csvDocument([["a", "b"], [1, "c;d"]])).toBe('﻿a;b\r\n1;"c;d"\r\n');
  });

  it("lets a line be shorter than the others", () => {
    expect(csvDocument([["a", "b"], ["só uma"]])).toBe("﻿a;b\r\nsó uma\r\n");
  });
});

describe("decimalComma", () => {
  it("writes the decimal comma Excel in Portuguese expects", () => {
    expect(decimalComma(12.5, 2)).toBe("12,50");
    expect(decimalComma(0, 2)).toBe("0,00");
    expect(decimalComma(33.333, 1)).toBe("33,3");
  });
});
