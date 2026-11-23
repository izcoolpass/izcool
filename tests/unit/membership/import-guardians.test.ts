import { describe, expect, it, vi } from "vitest";
import type { GuardianAccountRequest, GuardianFacts, GuardianImportPort } from "@/modules/guardianship";
import { readImport } from "@/modules/membership/application/import-rows";
import { applyImport, previewImport } from "@/modules/membership/application/imports";
import type { MembershipDeps } from "@/modules/membership/application/ports";
import { guessMapping, IMPORT_FIELDS, IMPORT_TEMPLATE, parseCsv } from "@/modules/membership/domain/csv";
import { parseRelationship } from "@/modules/membership/domain/import-guardians";
import { planImport, type ExistingMember, type Snapshot } from "@/modules/membership/domain/import-plan";

const TODAY = "2026-09-29";
const SCHOOL = "22222222-2222-4222-8222-222222222222";
const STAFF = { accountId: "11111111-1111-4111-8111-111111111111", requestIp: null, schoolId: SCHOOL };
const enc = (s: string) => new TextEncoder().encode(s);
const digestOf = (c: string) => `dg-${c}`;

function cpf(base: number): string {
  const d = String(100_000_000 + base * 7_919).slice(0, 9).split("").map(Number);
  for (const len of [9, 10]) {
    const sum = d.slice(0, len).reduce((acc, n, i) => acc + n * (len + 1 - i), 0);
    const rest = (sum * 10) % 11;
    d.push(rest === 10 ? 0 : rest);
  }
  return d.join("");
}

const HEAD = "nome;cpf;nascimento;email;responsavel_nome;responsavel_email;responsavel_parentesco;responsavel2_nome;responsavel2_email;responsavel2_parentesco";
const sheet = (...lines: string[]) => enc([HEAD, ...lines].join("\n"));
const read = (bytes: Uint8Array, kind: "student" | "employee" = "student") => {
  const out = readImport(kind, bytes, TODAY, digestOf);
  if (!out.ok) throw new Error(out.message);
  return out;
};

describe("guardian columns: header mapping and template", () => {
  it("maps accent/case variants and never lets the student's e-mail column take the guardian's", () => {
    const m = guessMapping(["Nome", "CPF", "Nascimento", "E-mail do Responsável", "Nome do Responsável", "Parentesco", "Responsável 2 - Nome", "E-mail do responsável 2", "Parentesco do Responsável 2"], "student");
    expect(m).toMatchObject({ fullName: 0, cpf: 1, birthDate: 2, guardianEmail: 3, guardianName: 4, guardianRelationship: 5, guardian2Name: 6, guardian2Email: 7, guardian2Relationship: 8 });
    expect(m.email).toBeUndefined();
    expect(guessMapping(["nome", "cpf", "nascimento", "email", "responsavel_email"], "student")).toMatchObject({ email: 3, guardianEmail: 4 });
  });

  it("the student template carries all six guardian columns and maps completely; the employee one has none", () => {
    const headers = parseCsv(IMPORT_TEMPLATE.student)[0] ?? [];
    expect(headers).toEqual(expect.arrayContaining(["responsavel_nome", "responsavel_email", "responsavel_parentesco", "responsavel2_nome", "responsavel2_email", "responsavel2_parentesco"]));
    const mapping = guessMapping(headers, "student");
    expect(IMPORT_FIELDS.student.filter((f) => mapping[f.key] === undefined)).toEqual([]);
    expect(IMPORT_TEMPLATE.employee).not.toContain("responsavel");
    expect(IMPORT_FIELDS.employee.some((f) => f.key.startsWith("guardian"))).toBe(false);
  });

  it("understands the relationship words with or without accents; blank is Outro", () => {
    expect(["Mãe", "mae", "PAI", "Responsável legal", "responsavel legal", "legal", "outro", ""].map(parseRelationship))
      .toEqual(["mother", "mother", "father", "legal_guardian", "legal_guardian", "legal_guardian", "other", "other"]);
    expect(parseRelationship("tio")).toBeNull();
  });
});

describe("readImport with guardians (D135)", () => {
  it("reads two guardians per student; the same guardian on several rows (siblings) is NOT a warning", () => {
    const out = read(sheet(
      `Ana Souza;${cpf(1)};14/03/2014;;Carla Souza;carla@exemplo.com;mãe;Paulo Silva;paulo@exemplo.com;pai`,
      `Beto Souza;${cpf(2)};10/05/2016;;Carla Souza;Carla@Exemplo.com;mae;;;`,
    ));
    expect(out.errors).toEqual([]);
    expect(out.warnings).toEqual([]);
    expect(out.rows[0]!.guardians).toEqual([
      { slot: 1, name: "Carla Souza", email: "carla@exemplo.com", relationship: "mother" },
      { slot: 2, name: "Paulo Silva", email: "paulo@exemplo.com", relationship: "father" },
    ]);
    expect(out.rows[1]!.guardians).toHaveLength(1);
  });

  it("repairs the e-mail with a warning; an invalid e-mail, a missing name or a missing e-mail skips only that guardian", () => {
    const out = read(sheet(
      `Ana Souza;${cpf(1)};14/03/2014;;Carla;carla@gmailcom;;;;`,
      `Beto Souza;${cpf(2)};14/03/2014;;Carla;nao-e-email;;Paulo;;`,
      `Caio Souza;${cpf(3)};14/03/2014;;;carla@exemplo.com;;C;c@exemplo.com;pai`,
    ));
    expect(out.errors).toEqual([]);
    expect(out.rows[0]!.guardians).toEqual([{ slot: 1, name: "Carla", email: "carla@gmail.com", relationship: "other" }]);
    expect(out.rows[1]!.guardians).toBeUndefined();
    expect(out.rows[2]!.guardians).toBeUndefined();
    expect(out.warnings.map((w) => `${w.line}:${w.message}`)).toEqual([
      "2:Responsável 1: e-mail corrigido de carla@gmailcom para carla@gmail.com.",
      "3:Responsável 1: e-mail inválido ignorado (nao-e-email).",
      "3:Responsável 2: falta o e-mail. Ignorado.",
      "4:Responsável 1: informe o nome, de 2 a 120 letras. Ignorado.",
      "4:Responsável 2: informe o nome, de 2 a 120 letras. Ignorado.",
    ]);
  });

  it("the same address in both slots keeps one; an unknown parentesco becomes Outro with a warning", () => {
    const out = read(sheet(`Ana Souza;${cpf(1)};14/03/2014;;Carla;carla@exemplo.com;tia;Carla Souza;CARLA@exemplo.com;mãe`));
    expect(out.rows[0]!.guardians).toEqual([{ slot: 1, name: "Carla", email: "carla@exemplo.com", relationship: "other" }]);
    expect(out.warnings.map((w) => w.message)).toEqual([expect.stringContaining("não reconhecido")]);
  });

  it("employees ignore the guardian columns", () => {
    const out = read(enc(`nome;cpf;nascimento;responsavel_nome;responsavel_email\nAna Souza;${cpf(1)};14/03/1985;Carla;carla@exemplo.com`), "employee");
    expect(out.rows[0]!.guardians).toBeUndefined();
    expect(out.warnings).toEqual([]);
  });

  it("a file with more than 1000 distinct guardian e-mails is refused with a clear message", () => {
    const lines = Array.from({ length: 1001 }, (_, i) => `Aluno Numero${i};${cpf(i + 1)};14/03/2014;;Pai Mae;p${i}@exemplo.com;;;;`);
    const out = readImport("student", sheet(...lines), TODAY, digestOf);
    expect(out).toMatchObject({ ok: false, message: expect.stringContaining("1000") });
  });
});

describe("preview and apply with guardians", () => {
  const request = { kind: "student", mode: "upsert", updateSuspended: "", filename: "turma.csv" };
  const file = sheet(
    `Ana Souza;${cpf(1)};14/03/2014;;Carla Souza;carla@exemplo.com;mãe;Paulo Silva;paulo@exemplo.com;pai`,
    `Beto Souza;${cpf(2)};10/05/2016;;Carla Souza;carla@exemplo.com;mãe;;;`,
  );
  const facts: GuardianFacts = { today: TODAY, liveLinks: new Map(), memberAccounts: new Map(), accounts: new Map([["carla@exemplo.com", { accountId: "acc-carla", status: "active" }]]) };

  function deps(snapshot?: Snapshot) {
    const empty: Snapshot = snapshot ?? { byDigest: new Map(), emailOwners: new Map(), missingActive: [], activeCount: 0, memberLimit: 10 };
    const guardians: GuardianImportPort = {
      facts: vi.fn(async () => facts),
      ensureAccounts: vi.fn(async (list: readonly GuardianAccountRequest[]) => new Map<string, string>(list.map((a, i) => [a.key, `auth-${i}`]))),
      deliverSoon: vi.fn(),
      demo: false,
    };
    const d = {
      store: { schoolToday: vi.fn(async () => TODAY) },
      cpf: { digest: digestOf, seal: (c: string) => `sealed-${c}`, open: (s: string) => s },
      limiter: { hit: vi.fn(async () => ({ allowed: true, retryAfterSeconds: 0 })) },
      events: { record: vi.fn(async () => undefined) },
      imports: {
        snapshot: vi.fn(async () => empty),
        apply: vi.fn(async (_s, meta, rows, errors) => ({
          plan: planImport({ kind: meta.kind, mode: meta.mode, updateSuspended: meta.updateSuspended, total: meta.total, rows, errors, snapshot: empty }), jobId: "job-1",
        })),
      },
      guardians,
      tokens: { sign: (v: string) => `signed:${v}`, verify: (t: string) => (t.startsWith("signed:") ? t.slice(7) : null) },
      hash: (b: Uint8Array) => `h${b.byteLength}`,
      now: () => 1_000,
    } as unknown as MembershipDeps;
    return { d, guardians };
  }

  it("the preview counts guardians, shows masked addresses only and lists the guardian warnings", async () => {
    const { d } = deps();
    const preview = await previewImport(d, STAFF, { ...request, bytes: file });
    if (!preview.success) throw new Error(preview.error.message);
    const { summary } = preview.data;
    expect(summary.guardians).toEqual({ links: 3, toExisting: 1, toInvite: 1, skipped: 0 });
    expect(summary.createdList.map((p) => p.guardians)).toEqual([["ca***@exemplo.com", "pa***@exemplo.com"], ["ca***@exemplo.com"]]);
    expect(JSON.stringify(summary)).not.toContain("carla@exemplo.com");
    expect(JSON.stringify(summary)).not.toContain("paulo@exemplo.com");
    expect(preview.data.token).not.toBeNull();
  });

  it("an adult student gets a warning in Ajustes automáticos and no guardian link", async () => {
    const { d } = deps();
    const adult = sheet(`Ana Souza;${cpf(1)};14/03/2000;;Carla Souza;carla@exemplo.com;mãe;;;`);
    const preview = await previewImport(d, STAFF, { ...request, bytes: adult });
    if (!preview.success) throw new Error(preview.error.message);
    expect(preview.data.summary.guardians.links).toBe(0);
    expect(preview.data.summary.warnings.map((w) => w.message)).toEqual([expect.stringContaining("18 anos")]);
  });

  it("unchanged members that only gain guardians are not 'nothing to do'", async () => {
    const one = sheet(`Ana Souza;${cpf(1)};14/03/2014;;Carla Souza;carla@exemplo.com;mãe;;;`);
    const member: ExistingMember = {
      id: "m1", kind: "student", status: "active", fullName: "Ana Souza", birthDate: "2014-03-14", email: null, phone: null, validUntil: null,
      enrollmentCode: null, course: null, classGroup: null, jobTitle: null, department: null, activated: false,
    };
    const snapshot: Snapshot = { byDigest: new Map([[digestOf(cpf(1)), member]]), emailOwners: new Map(), missingActive: [], activeCount: 1, memberLimit: 10 };
    const { d, guardians } = deps(snapshot);
    const preview = await previewImport(d, STAFF, { ...request, bytes: one });
    if (!preview.success) throw new Error(preview.error.message);
    expect(preview.data.summary).toMatchObject({ blocked: null, unchanged: 1 });
    expect(guardians.facts).toHaveBeenCalledWith(SCHOOL, ["m1"], ["carla@exemplo.com"], STAFF.accountId);
    expect(preview.data.token).not.toBeNull();
  });

  it("apply creates the Auth users of addresses without an account BEFORE the transaction, passes them in, and kicks the outbox", async () => {
    const { d, guardians } = deps();
    const preview = await previewImport(d, STAFF, { ...request, bytes: file });
    const token = preview.success ? preview.data.token! : "";
    const applied = await applyImport(d, STAFF, { ...request, bytes: file, token });
    expect(applied.success).toBe(true);
    expect(guardians.ensureAccounts).toHaveBeenCalledTimes(1);
    expect(vi.mocked(guardians.ensureAccounts).mock.calls[0]![0]).toEqual([{ key: "paulo@exemplo.com", email: "paulo@exemplo.com", name: "Paulo Silva" }]);
    const passed = vi.mocked(d.imports.apply).mock.calls[0]![6]!;
    expect(passed.accountIds).toEqual(new Map([["paulo@exemplo.com", "auth-0"]]));
    expect(guardians.deliverSoon).toHaveBeenCalledTimes(1);
  });

  it("a sheet without guardians never touches the guardian port", async () => {
    const { d, guardians } = deps();
    const plain = enc(`nome;cpf;nascimento\nAna Souza;${cpf(1)};14/03/2014`);
    const preview = await previewImport(d, STAFF, { ...request, bytes: plain });
    const token = preview.success ? preview.data.token! : "";
    await applyImport(d, STAFF, { ...request, bytes: plain, token });
    expect(guardians.facts).not.toHaveBeenCalled();
    expect(guardians.ensureAccounts).not.toHaveBeenCalled();
    expect(vi.mocked(d.imports.apply).mock.calls[0]![6]).toBeUndefined();
  });
});
