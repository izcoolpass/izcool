import { describe, expect, it, vi } from "vitest";
import { networkReport, type NetworkReportDeps } from "@/modules/tenancy/application/network-report";
import { networkReportCsv, type ReportUnit } from "@/modules/tenancy/domain/network-csv";
import { csvCell } from "@/shared/domain/csv";
import { compareUnits, networkViewQuery, periodPhrase } from "@/modules/tenancy/domain/network-report";

const unit = (over: Partial<ReportUnit & { id: string }>): ReportUnit & { id: string } => ({
  id: "u", name: "Unidade", city: null, state: null, status: "active", members: 0, memberLimit: 100, activated: 0,
  redemptions: 0, savings: "0", photosPending: 0, stalePhotos: 0, activePartners: 0, ...over,
});

describe("networkViewQuery", () => {
  it("defaults to 30 days by activation and ignores anything unknown", () => {
    expect(networkViewQuery.parse({})).toEqual({ periodo: "30d", comparar: "ativacao" });
    expect(networkViewQuery.parse({ periodo: "1y", comparar: "x" })).toEqual({ periodo: "30d", comparar: "ativacao" });
    expect(networkViewQuery.parse({ periodo: "mes", comparar: "economia" })).toEqual({ periodo: "mes", comparar: "economia" });
  });

  it("phrases the period", () => {
    expect(periodPhrase("7d")).toBe("nos últimos 7 dias");
    expect(periodPhrase("mes")).toBe("neste mês");
  });
});

describe("compareUnits", () => {
  const a = unit({ id: "a", name: "Alfa", members: 100, activated: 80, redemptions: 10, savings: "100.00" });
  const b = unit({ id: "b", name: "Beta", members: 300, activated: 60, redemptions: 30, savings: "50.50" });
  const c = unit({ id: "c", name: "Gama", members: 0, activated: 0 });

  it("ranks by activation, with the whole network's ratio (not the mean of ratios)", () => {
    const { rows, network } = compareUnits([b, c, a], "ativacao");
    expect(rows.map((r) => r.id)).toEqual(["a", "b", "c"]);
    expect(rows[0]).toMatchObject({ value: 0.8, share: 0.8 });
    expect(network).toBeCloseTo(140 / 400);
  });

  it("ranks counts against the best unit and gives the mean per unit", () => {
    const { rows, network } = compareUnits([a, b, c], "validacoes");
    expect(rows.map((r) => [r.id, r.share])).toEqual([["b", 1], ["a", 1 / 3], ["c", 0]]);
    expect(network).toBeCloseTo(40 / 3);
  });

  it("compares money in cents and plan use against each limit", () => {
    expect(compareUnits([a, b], "economia").rows.map((r) => [r.id, r.value])).toEqual([["a", 10000], ["b", 5050]]);
    const use = compareUnits([a, b], "uso");
    expect(use.rows[0]).toMatchObject({ id: "b", value: 3, share: 1 });
    expect(use.network).toBe(2);
  });

  it("breaks ties by name and handles an empty network", () => {
    expect(compareUnits([unit({ id: "z", name: "Zeta" }), unit({ id: "y", name: "Ápice" })], "validacoes").rows.map((r) => r.id)).toEqual(["y", "z"]);
    expect(compareUnits([], "economia")).toEqual({ rows: [], network: 0 });
  });
});

describe("networkReportCsv", () => {
  it("is ';'-separated with a decimal comma, a BOM and CRLF lines", () => {
    const csv = networkReportCsv([unit({ name: "Colégio; Centro", city: "Sorocaba", state: "SP", members: 50, activated: 25, redemptions: 3, savings: "12.50", stalePhotos: 1 })], "7d");
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const [header, line] = csv.slice(1).split("\r\n");
    expect(header).toContain("Validações (7 dias);Economia em R$ (7 dias)");
    expect(line).toBe('"Colégio; Centro";Sorocaba;SP;Ativa;50;100;50,0;25;50,0;3;12,50;0;1;0');
  });

  it("never lets a cell start a formula", () => {
    expect(csvCell("=HYPERLINK(\"x\")")).toBe("\"'=HYPERLINK(\"\"x\"\")\"");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell("@sum")).toBe("'@sum");
    expect(csvCell("Escola Boa")).toBe("Escola Boa");
  });

  it("also catches formulas behind blanks, NBSP or a line break (INPUT-4)", () => {
    expect(csvCell("  =1+1")).toBe("'  =1+1");
    expect(csvCell(" -2")).toBe("' -2");
    expect(csvCell("﻿@x")).toBe("'﻿@x");
    expect(csvCell("Escola\n=HYPERLINK(1)")).toBe("\"'Escola\n=HYPERLINK(1)\"");
    expect(csvCell("Escola\r\n +1")).toBe("\"'Escola\r\n +1\"");
    expect(csvCell("Escola São-José")).toBe("Escola São-José");
    expect(csvCell("Linha 1\nLinha 2")).toBe("\"Linha 1\nLinha 2\"");
  });
});

describe("networkReport use case", () => {
  function deps(allowed = true): NetworkReportDeps & { units: ReturnType<typeof vi.fn> } {
    return {
      units: vi.fn(async () => [unit({ name: "Alfa" })]),
      limiter: { hit: vi.fn(async () => (allowed ? { allowed: true as const } : { allowed: false as const, retryAfterSeconds: 120 })) },
      events: { record: vi.fn(async () => undefined) },
      now: () => new Date("2026-10-19T02:30:00Z"),
    } as never;
  }
  const viewer = { accountId: "11111111-1111-4111-8111-111111111111", requestIp: null };

  it("reads the period asked for and names the file by the local date", async () => {
    const d = deps();
    const result = await networkReport(d, viewer, { periodo: "90d" });
    expect(d.units).toHaveBeenCalledWith(viewer, "90d");
    // 02:30 UTC is still the 18th in São Paulo.
    expect(result).toMatchObject({ success: true, data: { filename: "relatorio-rede-90d-2026-10-18.csv" } });
  });

  it("is rate-limited per account and records the event", async () => {
    const d = deps(false);
    const result = await networkReport(d, viewer, {});
    expect(result).toMatchObject({ success: false, error: { code: "RATE_LIMITED", retryAfterSeconds: 120 } });
    expect(d.units).not.toHaveBeenCalled();
    expect(d.events.record).toHaveBeenCalledWith(expect.objectContaining({ kind: "rate_limit.network_report", statusCode: 429 }));
  });
});
