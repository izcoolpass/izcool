import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { isSavedCardExpired, SAVED_CARD_KEY, SAVED_CARD_MAX_AGE_DAYS, type SavedCard } from "@/modules/membership/domain/saved-card";

/** Runs the REAL public/offline.html + offline.js (D93) in jsdom. */
const html = readFileSync("public/offline.html", "utf8");
const script = readFileSync("public/offline.js", "utf8");
const DAY = 24 * 60 * 60 * 1000;

function card(over: Partial<SavedCard> = {}): SavedCard {
  return {
    v: 1, savedAt: new Date(Date.now() - DAY).toISOString(), title: "Carteirinha de estudante", fullName: "Bruno Aluno",
    schoolName: "Colégio Demo A", brandColor: "#0B3D91", memberCode: "DEMOA-7K3QX", validUntil: "31/12/2027",
    status: { label: "Ativa", tone: "success" }, ...over,
  };
}

function open(saved: unknown) {
  document.documentElement.innerHTML = html.replace(/^<!doctype html>/i, "");
  localStorage.clear();
  if (saved !== undefined) localStorage.setItem(SAVED_CARD_KEY, typeof saved === "string" ? saved : JSON.stringify(saved));
  window.eval(script);
  return document.getElementById("saved-card")!;
}

beforeEach(() => localStorage.clear());

describe("offline page with a carteirinha salva (D93)", () => {
  it("shows the code with the out-of-date warning and when it was updated", () => {
    const slot = open(card());
    expect(slot.hidden).toBe(false);
    expect(slot.textContent).toContain("Sem internet: estes dados podem estar desatualizados.");
    expect(slot.textContent).toContain("Atualizada em");
    expect(slot.querySelector(".code")?.textContent).toBe("DEMOA-7K3QX");
    expect(slot.textContent).toContain("Bruno Aluno");
    expect(slot.textContent).toContain("Válida até 31/12/2027");
    expect(slot.querySelector<HTMLElement>(".card")?.style.getPropertyValue("--school")).toBe("#0B3D91");
    expect(slot.querySelector("img")).toBeNull();
    // Status = colour + icon + text.
    expect(slot.querySelector(".status.success svg")).not.toBeNull();
    expect(slot.querySelector(".status")?.textContent).toBe("Ativa");
  });

  it("without a saved card, only the no-internet message", () => {
    expect(open(undefined).hidden).toBe(true);
    expect(document.querySelector("h1")?.textContent).toBe("Você está sem internet");
  });

  it("drops a copy older than 30 days, a malformed one and an unknown version", () => {
    for (const bad of [card({ savedAt: new Date(Date.now() - 31 * DAY).toISOString() }), "{not json", { ...card(), v: 2 }]) {
      expect(open(bad).hidden).toBe(true);
      expect(localStorage.getItem(SAVED_CARD_KEY)).toBeNull();
    }
  });

  it("renders stored text as text, never as HTML, and ignores a bad color", () => {
    const slot = open(card({ fullName: '<img src=x onerror="alert(1)">', brandColor: "red;background:url(x)" }));
    expect(slot.querySelector("img")).toBeNull();
    expect(slot.textContent).toContain('<img src=x onerror="alert(1)">');
    expect(slot.querySelector<HTMLElement>(".card")?.style.getPropertyValue("--school")).toBe("");
  });

  it("the domain rule matches the page: 30 days", () => {
    expect(SAVED_CARD_MAX_AGE_DAYS).toBe(30);
    expect(script).toContain(`"${SAVED_CARD_KEY}"`);
    const now = new Date();
    expect(isSavedCardExpired({ savedAt: new Date(now.getTime() - 29 * DAY).toISOString() }, now)).toBe(false);
    expect(isSavedCardExpired({ savedAt: new Date(now.getTime() - 31 * DAY).toISOString() }, now)).toBe(true);
    expect(isSavedCardExpired({ savedAt: "nope" }, now)).toBe(true);
  });
});
