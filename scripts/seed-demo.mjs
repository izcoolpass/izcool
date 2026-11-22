// Seeds the DEMO database with fictitious data for sales meetings (D121). Run nightly by
// .github/workflows/demo-reset.yml right after reset-demo.mjs and migrate.mjs.
//
// What it creates: the network "Rede Horizonte" and two schools, five persona logins (aluno,
// coordenacao, secretaria, loja, rede) whose password is derived from DEMO_LOGIN_SECRET, about 65
// cards (a few activated, a few with a pending activation code), six partner stores with offers,
// attendants and partnerships, and ~150 counter events over the last 60 days. No super admin.
// D122: also the eight fixed counter cases at Café Aroma (CPFs in lib/demo-cases.mjs, attendant PIN 4826),
// fictitious approved photos for the account holders and the cases, and logos for both schools and all six
// stores (generated here with sharp, uploaded through the Storage API). Nothing secret is printed.
//
// Safety: same guards as the reset (openDemoTarget): never production, the database must be the
// project in DEMO_PROJECT_REF and ALLOWED_TEST_PROJECT_REFS. Every account is @demo.izcool.com.br.
//
// Usage (CI): node scripts/seed-demo.mjs [--dry-run]
//   --dry-run  creates the auth users and does every insert in ONE transaction, prints the counts,
//              then rolls back, deletes the auth users it created and the storage files it uploaded (validate on a throwaway target).
import { randomInt, randomUUID } from "node:crypto";
import { DEMO_COUNTER_CASES, DEMO_COUNTER_PIN } from "./lib/demo-cases.mjs";
import { birthDate, CASE_PEOPLE, cryptoRng, DEMO_STORES, planRedemptions, randomCnpj, savingCents, slugify, uniqueNames } from "./lib/demo-data.mjs";
import { uploadTracker } from "./lib/demo-files.mjs";
import { logoWebp, portraitWebp } from "./lib/demo-images.mjs";
import { checkDemoSecret } from "./lib/demo-guard.mjs";
import { DEMO_EMAIL_DOMAIN, DEMO_PERSONAS, demoPassword } from "./lib/demo-login.mjs";
import { openDemoTarget } from "./lib/demo-target.mjs";
import { piiTools, randomCode, randomCpf, randomPassword } from "./lib/test-target.mjs";

const dryRun = process.argv.includes("--dry-run");
const secret = checkDemoSecret(process.env);
if (!secret.ok) {
  console.error(`Refused: ${secret.reason}.`);
  process.exit(2);
}

const { sql, supabase, admin, label } = openDemoTarget();
const files = uploadTracker(supabase.storage);
const { digest, encrypt } = piiTools();
const rng = cryptoRng;
const createdAuthIds = [];
class DryRunRollback extends Error {}

const CARD_YEAR = new Date().getUTCFullYear() + 1;
const COURSES = ["Inglês Básico", "Inglês Intermediário", "Inglês Avançado", "Espanhol Básico", "Espanhol Intermediário", "Preparatório TOEFL"];
const GROUPS = ["Turma A1 - Manhã", "Turma A2 - Tarde", "Turma B1 - Noite", "Turma B2 - Manhã", "Turma C1 - Noite"];
const pickOf = (list) => list[Math.floor(rng() * list.length)];

// --- People --------------------------------------------------------------------------------------
const PERSONA_NAMES = {
  aluno: "Bruno Almeida Costa", coordenacao: "Carla Menezes Duarte", secretaria: "Patrícia Souza Lima", loja: "Lúcia Ferraz Moreira", rede: "Rui Tavares Nogueira",
};
const takenNames = new Set([...Object.values(PERSONA_NAMES), ...Object.values(CASE_PEOPLE).map((p) => p.name)]);
const CASE_CPF = Object.fromEntries(DEMO_COUNTER_CASES.map((c) => [c.key, c.cpf.replace(/\D/g, "")]));

/** Card plans per school: how many cards of each flavour (persona aluno is added to the first school). */
const SCHOOLS = [
  {
    key: "centro", name: "Escola Horizonte Centro", slug: "horizonte-centro", prefix: "HZC", brand: "#1B5FAA", whatsapp: "+551140010001", cnpjSeed: 1,
    cards: { activated: 11, withCode: 5, plain: 14, suspended: 2, cancelled: 2, graduated: 2, employees: 3 },
  },
  {
    key: "jardins", name: "Escola Horizonte Jardins", slug: "horizonte-jardins", prefix: "HZJ", brand: "#117A65", whatsapp: "+551140020002", cnpjSeed: 2,
    cards: { activated: 6, withCode: 1, plain: 15, suspended: 1, cancelled: 1, graduated: 0, employees: 1 },
  },
];

function cardSpecs(school, personaFirst) {
  const { cards } = school;
  const specs = [];
  const add = (count, over) => {
    for (const name of uniqueNames(count, rng, takenNames)) specs.push({ schoolKey: school.key, kind: "student", status: "active", name, account: false, withCode: false, ...over });
  };
  // D122: the eight fixed counter cases (all at the first school), each with its own CPF and, where it
  // matters, a SQL date fix. Only the aluno persona has an account.
  if (personaFirst) {
    for (const [key, p] of Object.entries(CASE_PEOPLE)) {
      specs.push({ schoolKey: school.key, kind: p.kind, status: p.status, name: p.name, account: Boolean(p.persona), persona: p.persona, withCode: false, caseKey: key, cpf: CASE_CPF[key], photo: p.photo, fix: p.fix });
    }
  }
  add(cards.activated, { account: true, photo: "approved" });
  add(cards.withCode, { withCode: true });
  add(cards.plain, {});
  add(cards.suspended, { status: "suspended" });
  add(cards.cancelled, { status: "cancelled" });
  add(cards.graduated, { status: "graduated" });
  add(cards.employees, { kind: "employee" });
  return specs;
}

/** The card plan and one confirmed auth user per login (personas with the derived password, the rest random). */
async function createLogins() {
  const specs = SCHOOLS.flatMap((s, i) => cardSpecs(s, i === 0));
  const accounts = new Map(); // email -> { id, fullName }
  const create = async (email, fullName, password) => {
    const { data, error } = await admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: fullName } });
    if (error) throw new Error(`could not create ${email}: ${error.message}`);
    createdAuthIds.push(data.user.id);
    accounts.set(email, { id: data.user.id, fullName });
  };
  for (const [key, email] of Object.entries(DEMO_PERSONAS)) await create(email, PERSONA_NAMES[key], demoPassword(process.env.DEMO_LOGIN_SECRET, email));
  for (const spec of specs.filter((s) => s.account && !s.persona)) {
    spec.email = `${slugify(spec.name)}@${DEMO_EMAIL_DOMAIN}`;
    await create(spec.email, spec.name, randomPassword());
  }
  return { specs, accounts };
}

/** Random 4-digit PINs, distinct inside one store and never one of `avoid`. Never printed. */
const randomPins = (count, avoid = []) => {
  const pins = new Set();
  while (pins.size < count) {
    const pin = String(randomInt(1000, 10000));
    if (!avoid.includes(pin)) pins.add(pin);
  }
  return [...pins];
};

/** Runs the jobs `limit` at a time. */
async function inBatches(jobs, limit = 5) {
  for (let i = 0; i < jobs.length; i += limit) await Promise.all(jobs.slice(i, i + limit).map((job) => job()));
}

/** D122: the case dates, computed in SQL in the school's calendar (America/Sao_Paulo), never through JS dates. */
async function applyCaseDates(tx, specs) {
  const ids = (pick) => specs.filter(pick).map((s) => s.id);
  // Everyone but the birthday case has a birthday in ANOTHER month, so only that card shows the birthday offer.
  await tx`update app.members set birth_date = make_date(1997, ((extract(month from now() at time zone 'America/Sao_Paulo')::int + 5) % 12) + 1, 10)
            where id in ${tx(ids((s) => s.caseKey && s.fix !== "birthday"))}`;
  await tx`update app.members set birth_date = make_date(1998, extract(month from now() at time zone 'America/Sao_Paulo')::int, 15)
            where id in ${tx(ids((s) => s.fix === "birthday"))}`;
  await tx`update app.members set valid_until = (now() at time zone 'America/Sao_Paulo')::date - 30 where id in ${tx(ids((s) => s.fix === "expired"))}`;
}

/**
 * D122: current photos, left as the app's flow leaves them (draft, then pending, then approved by the
 * school): path `<member id>/<uuid>.webp` in the private `member-photos` bucket, 800x1000 WebP. The
 * transition triggers need a signed-in member and a different reviewer, so they are skipped for this one
 * statement (session_replication_role = replica) and the final rows are inserted directly.
 */
async function seedPhotos(tx, specs, schoolId, reviewerId) {
  const rows = specs.filter((s) => s.photo).map((s) => ({ member_id: s.id, school_id: schoolId[s.schoolKey], status: s.photo, storage_path: `${s.id}/${randomUUID()}.webp` }));
  await inBatches(rows.map((row, i) => async () => files.put("member-photos", row.storage_path, await portraitWebp(i))));
  await tx`set local session_replication_role = replica`;
  await tx`insert into app.member_photos (member_id, school_id, storage_path, status, is_current, created_at, submitted_at, reviewed_by, reviewed_at)
    select j.member_id, j.school_id, j.storage_path, j.status::app.photo_status, true, m.created_at + interval '2 days', m.created_at + interval '2 days 1 minute',
           case when j.status = 'approved' then ${reviewerId}::uuid end, case when j.status = 'approved' then m.created_at + interval '3 days' end
      from jsonb_to_recordset(${JSON.stringify(rows)}::text::jsonb) as j(member_id uuid, school_id uuid, storage_path text, status text)
      join app.members m on m.id = j.member_id and m.school_id = j.school_id`;
  await tx`set local session_replication_role = origin`;
}

/** D122: both school logos (256x256 WebP, `<school id>/<uuid>.webp` in `school-logos`, `school_settings.logo_path`). */
async function seedSchoolLogos(tx, schoolId) {
  for (const [key, id] of Object.entries(schoolId)) {
    const path = `${id}/${randomUUID()}.webp`;
    await files.put("school-logos", path, await logoWebp(key));
    await tx`update app.school_settings set logo_path = ${path} where school_id = ${id}`;
  }
}

async function seed(tx, { specs, accounts }) {
  // Schools, network, settings ---------------------------------------------------------------------
  const [network] = await tx`insert into app.networks (name, slug) values ('Rede Horizonte', 'rede-horizonte') returning id`;
  const schoolId = {};
  for (const s of SCHOOLS) {
    const [row] = await tx`insert into app.schools (plan_id, name, slug, member_code_prefix, member_limit, network_id, status, city, state, cnpj)
      values ('essencial', ${s.name}, ${s.slug}, ${s.prefix}, 200, ${network.id}, 'active', 'São Paulo', 'SP', ${randomCnpj(rng)}) returning id`;
    schoolId[s.key] = row.id;
    await tx`insert into app.school_settings (school_id, brand_color, whatsapp_number) values (${row.id}, ${s.brand}, ${s.whatsapp})`;
  }

  // Accounts: the auth users already exist (created before the transaction) ------------------------
  const verifiedAt = new Date().toISOString();
  const accountRows = [...accounts].map(([email, a]) => ({ id: a.id, email, status: "active", email_verified_at: verifiedAt, full_name: a.fullName }));
  await tx`insert into app.accounts ${tx(accountRows, "id", "email", "status", "email_verified_at", "full_name")}`;
  const accountId = (email) => accounts.get(email).id;

  // Cards, details and activation codes ------------------------------------------------------------
  const cardRows = specs.map((spec) => {
    const cpf = spec.cpf ?? randomCpf();
    spec.cpf = cpf;
    return {
      school_id: schoolId[spec.schoolKey], kind: spec.kind, full_name: spec.name, cpf_digest: digest(cpf, "cpf"), cpf_ciphertext: encrypt(cpf, "members.cpf"),
      birth_date: birthDate(rng, spec.kind), account_id: spec.persona ? accountId(DEMO_PERSONAS.aluno) : spec.email ? accountId(spec.email) : null,
      activated_at: spec.account ? verifiedAt : null, valid_until: spec.kind === "employee" ? null : `${CARD_YEAR}-12-31`, status: spec.status,
    };
  });
  const inserted = await tx`insert into app.members ${tx(cardRows, "school_id", "kind", "full_name", "cpf_digest", "cpf_ciphertext", "birth_date", "account_id", "activated_at", "valid_until", "status")}
    returning id, member_code, cpf_digest`;
  const byDigest = new Map(inserted.map((r) => [r.cpf_digest, r]));
  specs.forEach((spec, i) => Object.assign(spec, { id: byDigest.get(cardRows[i].cpf_digest).id, code: byDigest.get(cardRows[i].cpf_digest).member_code }));

  const students = specs.filter((s) => s.kind === "student");
  await tx`insert into app.student_details ${tx(students.map((s, i) => ({
    member_id: s.id, school_id: schoolId[s.schoolKey], kind: "student", enrollment_code: `HZ${CARD_YEAR - 1}${String(1000 + i)}`, course: pickOf(COURSES), class_group: pickOf(GROUPS),
  })), "member_id", "school_id", "kind", "enrollment_code", "course", "class_group")}`;
  const staff = specs.filter((s) => s.kind === "employee");
  await tx`insert into app.employee_details ${tx(staff.map((s) => ({ member_id: s.id, school_id: schoolId[s.schoolKey], kind: "employee", job_title: pickOf(["Professor", "Professora", "Atendente"]), department: pickOf(["Pedagógico", "Secretaria"]) })), "member_id", "school_id", "kind", "job_title", "department")}`;
  const codeRows = specs.filter((s) => s.withCode).map((s) => ({ member_id: s.id, school_id: schoolId[s.schoolKey], code_digest: digest(randomCode(), "activation_code") }));
  await tx`insert into app.activation_codes ${tx(codeRows, "member_id", "school_id", "code_digest")}`;
  // Cards were registered months ago and activated days after; computed in SQL, never through JS dates.
  await tx`update app.members set created_at = now() - (70 + random() * 50) * interval '1 day' where school_id in ${tx(Object.values(schoolId))}`;
  await tx`update app.members set activated_at = least(created_at + (1 + random() * 9) * interval '1 day', now() - interval '1 hour') where account_id is not null and school_id in ${tx(Object.values(schoolId))}`;

  await applyCaseDates(tx, specs);
  await seedPhotos(tx, specs, schoolId, accountId(DEMO_PERSONAS.coordenacao));
  await seedSchoolLogos(tx, schoolId);

  // Stores: partner, location, attendants -----------------------------------------------------------
  const stores = [];
  for (const def of DEMO_STORES) {
    const [partner] = await tx`insert into app.partners (trade_name, legal_name, cnpj, category_id, description, phone, whatsapp, instagram, website, avg_ticket, status)
      values (${def.tradeName}, ${def.legalName}, ${randomCnpj(rng)}, ${def.category}, ${def.description}, ${def.phone}, ${def.whatsapp}, ${def.instagram}, ${def.website}, ${def.avgTicket}, 'active') returning id`;
    const loc = def.locations[0];
    const [location] = await tx`insert into app.partner_locations (partner_id, label, address, street_number, complement, neighborhood, city, state, postal_code, lat, lng, opening_hours)
      values (${partner.id}, ${loc.label}, ${loc.address}, ${loc.number}, ${loc.complement ?? null}, ${loc.neighborhood}, 'São Paulo', 'SP', ${loc.postalCode}, ${loc.lat}, ${loc.lng}, ${JSON.stringify(loc.hours)}::text::jsonb) returning id`;
    const logoPath = `${partner.id}/${randomUUID()}.webp`;
    await files.put("partner-logos", logoPath, await logoWebp(def.key));
    await tx`update app.partners set logo_path = ${logoPath} where id = ${partner.id}`;
    stores.push({ def, partnerId: partner.id, locationId: location.id, staffIds: [], offers: [] });
  }
  // D122: the demo attendant of Café Aroma has the fixed PIN shown on the counter screen; the others get random PINs.
  const staffRows = stores.flatMap((st) => {
    const fixed = st.def.key === "cafe";
    const pins = fixed ? [DEMO_COUNTER_PIN, ...randomPins(1, [DEMO_COUNTER_PIN])] : randomPins(2);
    return (fixed ? ["Atendente Demo", "Marcos - Caixa"] : ["Juliana - Caixa", "Marcos - Caixa"]).map((name, i) => ({
      partner_id: st.partnerId, location_id: st.locationId, display_name: name, pin_digest: digest(`${st.partnerId}:${pins[i]}`, "pin"),
    }));
  });
  const attendants = await tx`insert into app.partner_staff ${tx(staffRows, "partner_id", "location_id", "display_name", "pin_digest")} returning id, partner_id`;
  for (const a of attendants) stores.find((st) => st.partnerId === a.partner_id).staffIds.push(a.id);

  // Roles ------------------------------------------------------------------------------------------
  const cafe = stores.find((st) => st.def.key === "cafe");
  const scope = (account_id, role, over) => ({ account_id, role, network_id: null, school_id: null, partner_id: null, ...over });
  const roles = [
    scope(accountId(DEMO_PERSONAS.rede), "network_admin", { network_id: network.id }),
    scope(accountId(DEMO_PERSONAS.coordenacao), "school_admin", { school_id: schoolId.centro }),
    scope(accountId(DEMO_PERSONAS.secretaria), "school_staff", { school_id: schoolId.centro }),
    scope(accountId(DEMO_PERSONAS.loja), "partner_owner", { partner_id: cafe.partnerId }),
  ];
  await tx`insert into app.role_assignments ${tx(roles, "account_id", "role", "network_id", "school_id", "partner_id")}`;

  // Partnerships and offers ------------------------------------------------------------------------
  const partnershipRows = stores.flatMap((st) => Object.entries(st.def.schools).map(([key, status]) => ({ school_id: schoolId[key], partner_id: st.partnerId, status, schoolKey: key })));
  const partnerships = await tx`insert into app.partnerships ${tx(partnershipRows, "school_id", "partner_id", "status")} returning id, school_id, partner_id, status`;
  await tx`update app.partnerships set created_at = now() - interval '80 days', started_at = now() - interval '75 days' where status = 'active'`;
  const benefitRows = partnerships.filter((p) => p.status === "active").flatMap((p) => {
    const st = stores.find((s) => s.partnerId === p.partner_id);
    return st.def.offers.map((o) => ({
      audience: o.audience ?? "todos", partnership_id: p.id, school_id: p.school_id, partner_id: p.partner_id, title: o.title, description: o.description, offer_type: o.offerType,
      discount_type: o.discountType, discount_value: o.discountValue, limit_rule: o.limitRule, limit_qty: 1, limit_scope: "member", approval_status: "approved", status: "active",
    }));
  });
  const benefits = await tx`insert into app.benefits ${tx(benefitRows, "partnership_id", "school_id", "partner_id", "title", "description", "offer_type", "discount_type", "discount_value", "audience", "limit_rule", "limit_qty", "limit_scope", "approval_status", "status")}
    returning id, school_id, partner_id, title`;
  for (const b of benefits) {
    const st = stores.find((s) => s.partnerId === b.partner_id);
    const def = st.def.offers.find((o) => o.title === b.title);
    st.offers.push({ schoolId: b.school_id, benefitId: b.id, discountType: def.discountType, discountValue: def.discountValue, limitRule: def.limitRule, offerType: def.offerType, audience: def.audience ?? "todos" });
  }
  // The counter lists offers by creation time and shows the first refusal: keep the catalogue order of each store.
  const order = benefits.map((b) => ({ id: b.id, n: stores.find((s) => s.partnerId === b.partner_id).def.offers.findIndex((o) => o.title === b.title) }));
  await tx`update app.benefits b set created_at = now() - interval '75 days' + o.n * interval '1 minute'
             from jsonb_to_recordset(${JSON.stringify(order)}::text::jsonb) as o(id uuid, n int) where b.id = o.id`;

  // D122: the "limite atingido" case already used Café Aroma's one-per-day offer TODAY. `now()` is inside the school's day by construction.
  const limitCard = specs.find((s) => s.caseKey === "limite");
  const comboOffer = cafe.offers.find((o) => o.limitRule === "per_day" && o.schoolId === schoolId.centro);
  const comboSaved = (savingCents({ discountType: comboOffer.discountType, discountValue: comboOffer.discountValue, purchaseCents: null, avgTicketCents: cafe.def.avgTicket * 100 }) / 100).toFixed(2);
  await tx`insert into app.redemptions (created_at, school_id, partner_id, location_id, benefit_id, member_id, member_kind, member_code, staff_id, method, status,
                                        purchase_amount, discount_amount, saved_amount, value_mode, photo_confirmed)
    values (now(), ${schoolId.centro}, ${cafe.partnerId}, ${cafe.locationId}, ${comboOffer.benefitId}, ${limitCard.id}, ${limitCard.kind}::app.member_kind, ${limitCard.code},
            ${cafe.staffIds[1]}, 'cpf', 'approved', null, ${comboSaved}, ${comboSaved}, 'estimated', true)`;

  // Usage history: 60 days, timestamps built INSIDE SQL (a JS Date would lose microseconds) --------
  const plan = planRedemptions({
    stores: stores.map((st) => ({ partnerId: st.partnerId, locationId: st.locationId, staffIds: st.staffIds, avgTicket: st.def.avgTicket, weight: st.def.weight, offers: st.offers })),
    // Case cards (except the aluno persona) stay out of the random history: their verdicts must not depend on chance.
    members: specs.filter((s) => s.status === "active" && (!s.caseKey || s.persona)).map((s) => ({ id: s.id, schoolId: schoolId[s.schoolKey], kind: s.kind, code: s.code, weight: s.account ? 4 : 1 })),
    count: 150, rng,
  });
  await tx`insert into app.redemptions (created_at, school_id, partner_id, location_id, benefit_id, member_id, member_kind, member_code, staff_id, method, status, deny_reason,
                                        purchase_amount, discount_amount, saved_amount, value_mode, photo_confirmed, cancelled_by, cancelled_at, cancel_reason)
    select t.created_at, t.school_id, t.partner_id, t.location_id, t.benefit_id, t.member_id, t.member_kind::app.member_kind, t.member_code, t.staff_id,
           t.method::app.redemption_method, t.status::app.redemption_status, t.deny_reason::app.deny_reason, t.purchase_amount, t.discount_amount, t.saved_amount,
           t.value_mode::app.value_mode, t.photo_confirmed,
           case when t.status = 'cancelled' then t.staff_id end, case when t.status = 'cancelled' then t.created_at + interval '12 minutes' end, t.cancel_reason
      from (select x.*, case when x.days_ago = 0 then now() - make_interval(mins => x.ago_minutes)
                             else (date_trunc('day', now() at time zone 'America/Sao_Paulo') - make_interval(days => x.days_ago) + make_interval(mins => x.minutes)) at time zone 'America/Sao_Paulo' end as created_at
              from jsonb_to_recordset(${JSON.stringify(plan)}::text::jsonb) as x(school_id uuid, partner_id uuid, location_id uuid, benefit_id uuid, member_id uuid, member_kind text,
                   member_code text, staff_id uuid, method text, status text, deny_reason text, purchase_amount numeric, discount_amount numeric, saved_amount numeric,
                   value_mode text, photo_confirmed boolean, cancel_reason text, days_ago int, minutes int, ago_minutes int)) t`;
  await tx`update app.benefits b set redemptions_count = u.n
             from (select benefit_id, count(*)::int as n from app.redemptions where status = 'approved' group by benefit_id) u where b.id = u.benefit_id`;
  await tx`update app.partner_staff ps set last_used_at = u.last_at
             from (select staff_id, max(created_at) as last_at from app.redemptions group by staff_id) u where ps.id = u.staff_id`;

  const [counts] = await tx`select (select count(*)::int from app.members) as members, (select count(*)::int from app.members where account_id is not null) as activated,
    (select count(*)::int from app.activation_codes) as codes, (select count(*)::int from app.partners) as partners,
    (select count(*)::int from app.benefits) as benefits, (select count(*)::int from app.redemptions) as redemptions,
    (select count(*)::int from app.redemptions where status = 'approved') as approved, (select min(created_at)::date::text from app.redemptions) as first_day`;
  if (dryRun) {
    // The facts the counter's verdict reads for each case (same expressions as counter-facts.ts), to eyeball them.
    const facts = await tx`select m.full_name, m.kind::text as kind, m.status::text as status,
        (m.valid_until is not null and m.valid_until < (now() at time zone s.time_zone)::date) as expired,
        exists (select 1 from app.member_photos mp where mp.member_id = m.id and mp.status = 'approved' and mp.is_current) as photo,
        (extract(month from (now() at time zone s.time_zone)) = extract(month from m.birth_date)) as birth_month,
        (select count(*)::int from app.redemptions r join app.partners p on p.id = r.partner_id
          where r.member_id = m.id and p.trade_name = 'Café Aroma' and r.status = 'approved') as cafe_visits,
        (select count(*)::int from app.redemptions r join app.benefits b on b.id = r.benefit_id
          where r.member_id = m.id and b.limit_rule = 'per_day' and b.title like 'Combo%' and r.status = 'approved'
            and r.created_at >= date_trunc('day', now() at time zone s.time_zone) at time zone s.time_zone) as combo_today
      from app.members m join app.schools s on s.id = m.school_id where m.id in ${tx(specs.filter((x) => x.caseKey).map((x) => x.id))} order by m.full_name`;
    console.table(facts);
    console.log("dry run counts:", JSON.stringify(counts));
    throw new DryRunRollback();
  }
  return counts;
}

let counts = null;
try {
  const logins = await createLogins();
  counts = await sql.begin((tx) => seed(tx, logins));
} catch (error) {
  if (!(error instanceof DryRunRollback)) {
    console.error(`demo seed failed: ${error.message}`);
    process.exitCode = 1;
  }
} finally {
  // A failed or dry run leaves nothing behind: the SQL part rolled back, so the logins go too.
  if (dryRun || process.exitCode === 1) {
    for (const id of createdAuthIds) await admin.deleteUser(id);
    if (createdAuthIds.length > 0) console.log(`removed ${createdAuthIds.length} auth user(s) created by this run`);
    // The uploaded photos and logos are not part of the transaction: remove exactly what this run uploaded.
    const uploadedCount = files.uploaded.length;
    try {
      const removed = await files.removeAll();
      if (uploadedCount > 0) console.log(`removed ${removed} storage file(s) uploaded by this run`);
    } catch (error) {
      console.error(`could not remove the ${uploadedCount} uploaded file(s): ${error.message}`);
      process.exitCode = 1;
    }
  }
  await sql.end({ timeout: 5 });
}

if (counts) {
  console.log(`Demo seeded (${label}): ${counts.members} cards (${counts.activated} activated, ${counts.codes} pending codes), ${counts.partners} stores, ${counts.benefits} offers, ${counts.redemptions} counter events (${counts.approved} approved) since ${counts.first_day}.`);
  console.log(`Logins: ${Object.values(DEMO_PERSONAS).join(", ")} (password derived from DEMO_LOGIN_SECRET).`);
}
