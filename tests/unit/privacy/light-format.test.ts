import { describe, expect, it } from "vitest";
import { parseLegalText } from "@/modules/privacy";

const t = (text: string) => ({ kind: "text", text });
const b = (text: string) => ({ kind: "strong", text });

describe("light format parser (D126)", () => {
  it("keeps old plain bodies as paragraphs", () => {
    expect(parseLegalText("Um.\n\nDois.")).toEqual([
      { kind: "paragraph", content: [t("Um.")] },
      { kind: "paragraph", content: [t("Dois.")] },
    ]);
  });

  it("joins single line breaks of a paragraph with a space", () => {
    expect(parseLegalText("linha um\nlinha dois")).toEqual([{ kind: "paragraph", content: [t("linha um linha dois")] }]);
  });

  it("reads headings and subheadings", () => {
    expect(parseLegalText("## Título\n\n### Sub")).toEqual([
      { kind: "heading", level: 2, content: [t("Título")] },
      { kind: "heading", level: 3, content: [t("Sub")] },
    ]);
  });

  it("reads bullet and numbered lists", () => {
    expect(parseLegalText("- a\n- b\n\n1. um\n2. dois")).toEqual([
      { kind: "list", ordered: false, start: 1, items: [[t("a")], [t("b")]] },
      { kind: "list", ordered: true, start: 1, items: [[t("um")], [t("dois")]] },
    ]);
  });

  it("keeps the number an ordered list starts at", () => {
    expect(parseLegalText("3. três\n4. quatro")).toEqual([{ kind: "list", ordered: true, start: 3, items: [[t("três")], [t("quatro")]] }]);
    expect(parseLegalText("5. cinco\n\n- x")).toEqual([
      { kind: "list", ordered: true, start: 5, items: [[t("cinco")]] },
      { kind: "list", ordered: false, start: 1, items: [[t("x")]] },
    ]);
  });

  it("reads bold inside any line", () => {
    expect(parseLegalText("Isto é **importante** mesmo.")).toEqual([{ kind: "paragraph", content: [t("Isto é "), b("importante"), t(" mesmo.")] }]);
    expect(parseLegalText("- item **forte**")).toEqual([{ kind: "list", ordered: false, start: 1, items: [[t("item "), b("forte")]] }]);
    expect(parseLegalText("## **Todo** negrito")).toEqual([{ kind: "heading", level: 2, content: [b("Todo"), t(" negrito")] }]);
  });

  it("leaves an unmatched ** as text", () => {
    expect(parseLegalText("a ** b")).toEqual([{ kind: "paragraph", content: [t("a ** b")] }]);
  });

  it("splits mixed content without blank lines and treats HTML as plain text", () => {
    expect(parseLegalText("Intro\n## Meio\n- x\nFim <b>oi</b>\r\n")).toEqual([
      { kind: "paragraph", content: [t("Intro")] },
      { kind: "heading", level: 2, content: [t("Meio")] },
      { kind: "list", ordered: false, start: 1, items: [[t("x")]] },
      { kind: "paragraph", content: [t("Fim <b>oi</b>")] },
    ]);
  });

  it("returns no block for an empty text and treats a bare marker as a paragraph", () => {
    expect(parseLegalText("  \n\n ")).toEqual([]);
    expect(parseLegalText("##")).toEqual([{ kind: "paragraph", content: [t("##")] }]);
  });
});
