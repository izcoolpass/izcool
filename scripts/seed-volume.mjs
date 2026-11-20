// Fills one extra TEST school, "Colégio Volume", with thousands of members so the school screens can
// be measured at a realistic size (scripts/perf-pages.mjs measures it when it exists). Idempotent:
// it only tops the school up to the requested size. Needs `npm run db:seed` first (the demo network).
//
// Safety (AGENTS.md): only local databases or projects listed in ALLOWED_TEST_PROJECT_REFS.
//
// Usage: node --env-file=.env.local scripts/seed-volume.mjs [--students 3000]
import { parseArgs } from "node:util";
import { fixtures, openTestTarget, randomCpf } from "./lib/test-target.mjs";

const { values } = parseArgs({ options: { students: { type: "string", default: "3000" } } });
const students = Number(values.students);
if (!Number.isInteger(students) || students < 1 || students > 20_000) throw new Error("--students must be 1..20000");
const employees = Math.ceil(students / 10);
const BATCH = 500;

const target = openTestTarget();
const { sql, label } = target;
const { school, digest, encrypt } = fixtures(target);

const FIRST = ["Ana", "Bruno", "Carla", "Diego", "Elisa", "Felipe", "Gabriela", "Heitor", "Isabela", "João", "Larissa", "Marcos", "Natália", "Otávio", "Paula", "Rafael"];
const LAST = ["Almeida", "Barbosa", "Cardoso", "Dias", "Esteves", "Ferreira", "Gomes", "Lima", "Moraes", "Nunes", "Oliveira", "Pereira", "Rocha", "Souza"];
const COURSES = ["Ensino Fundamental", "Ensino Médio", "Técnico em Informática"];
const pick = (list, i) => list[i % list.length];
// Mostly active, with every other status present so the counters have something to count.
const studentStatus = (i) => (i % 20 === 0 ? "suspended" : i % 10 === 1 ? "graduated" : "active");

async function topUp(schoolId, kind, wanted) {
  const [{ have }] = await sql`select count(*)::int as have from app.members where school_id = ${schoolId} and kind = ${kind}`;
  for (let start = have; start < wanted; start += BATCH) {
    const rows = [];
    for (let i = start; i < Math.min(wanted, start + BATCH); i++) {
      const cpf = randomCpf();
      rows.push({
        school_id: schoolId,
        kind,
        full_name: `${pick(FIRST, i)} ${pick(LAST, i * 7)} ${pick(LAST, i * 3 + 1)} ${i}`,
        cpf_digest: digest(cpf, "cpf"),
        cpf_ciphertext: encrypt(cpf, "members.cpf"),
        birth_date: kind === "student" ? "2008-04-10" : "1985-09-21",
        status: kind === "student" ? studentStatus(i) : "active",
        valid_until: kind === "student" ? "2027-12-31" : null,
      });
    }
    const inserted = await sql`insert into app.members ${sql(rows)} on conflict (school_id, cpf_digest) do nothing returning id`;
    if (kind === "student") {
      const details = inserted.map((m, i) => ({
        member_id: m.id, school_id: schoolId, course: pick(COURSES, start + i), class_group: `${(start + i) % 9 + 1}º ${"ABCD"[(start + i) % 4]}`,
      }));
      if (details.length > 0) await sql`insert into app.student_details ${sql(details)} on conflict do nothing`;
    } else {
      const details = inserted.map((m, i) => ({ member_id: m.id, school_id: schoolId, job_title: pick(["Professor", "Secretaria", "Coordenação"], start + i) }));
      if (details.length > 0) await sql`insert into app.employee_details ${sql(details)} on conflict do nothing`;
    }
    process.stdout.write(`\r  ${kind}: ${Math.min(wanted, start + BATCH)}/${wanted}`);
  }
  process.stdout.write("\n");
}

try {
  const [network] = await sql`select id from app.networks where slug = 'rede-demo'`;
  if (!network) throw new Error("Rede Demo not found: run `npm run db:seed` first.");
  const schoolId = await school("escola-volume", "Colégio Volume", "VOLUM", network.id, students + employees + 100);
  console.log(`Filling Colégio Volume (${label}) to ${students} students and ${employees} employees…`);
  await topUp(schoolId, "student", students);
  await topUp(schoolId, "employee", employees);
  await sql`analyze app.members, app.student_details, app.employee_details`;
  console.log("Done.");
} finally {
  await sql.end({ timeout: 5 });
}
