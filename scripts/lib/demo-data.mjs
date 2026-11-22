// Pure building blocks of the demo seed (D121): fictitious names, CNPJs, the store catalogue and the
// redemption history plan. No I/O; the random source is injectable so tests are deterministic.
// Unit-tested in tests/unit/harness/demo-data.test.ts.
import { randomInt } from "node:crypto";

export const cryptoRng = () => randomInt(0, 2 ** 32) / 2 ** 32;

/** Small seedable generator for tests (mulberry32). */
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const pick = (list, rng) => list[Math.floor(rng() * list.length)];

const FIRST_NAMES = [
  "Ana", "Beatriz", "Bruna", "Camila", "Carolina", "Clara", "Daniela", "Eduarda", "Fernanda", "Gabriela", "Helena", "Isabela",
  "Juliana", "Larissa", "Letícia", "Luiza", "Mariana", "Natália", "Patrícia", "Rafaela", "Sofia", "Tatiana", "Vitória", "Yasmin",
  "André", "Bruno", "Caio", "Daniel", "Eduardo", "Felipe", "Gabriel", "Guilherme", "Henrique", "João", "Leonardo", "Lucas",
  "Marcelo", "Mateus", "Pedro", "Rafael", "Ricardo", "Rodrigo", "Thiago", "Vinícius",
];
const LAST_NAMES = [
  "Almeida", "Barbosa", "Cardoso", "Carvalho", "Castro", "Costa", "Dias", "Duarte", "Fernandes", "Ferreira", "Freitas", "Gomes",
  "Lima", "Machado", "Martins", "Melo", "Moreira", "Nascimento", "Nunes", "Oliveira", "Pereira", "Ramos", "Ribeiro", "Rocha",
  "Santos", "Silva", "Soares", "Souza", "Teixeira", "Vieira",
];

export const slugify = (text) =>
  text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");

/** `count` distinct "First Last Last" names, avoiding anything already in `taken` (which is updated). */
export function uniqueNames(count, rng, taken = new Set()) {
  const names = [];
  let guard = 0;
  while (names.length < count) {
    if (++guard > count * 200) throw new Error("not enough distinct names");
    const name = `${pick(FIRST_NAMES, rng)} ${pick(LAST_NAMES, rng)} ${pick(LAST_NAMES, rng)}`;
    if (taken.has(name)) continue;
    taken.add(name);
    names.push(name);
  }
  return names;
}

/** A birth date (YYYY-MM-DD): a student aged 14 to 45, or an employee aged 25 to 55. */
export function birthDate(rng, kind = "student") {
  const [min, max] = kind === "employee" ? [25, 55] : [14, 45];
  const year = new Date().getUTCFullYear() - (min + Math.floor(rng() * (max - min)));
  const month = 1 + Math.floor(rng() * 12);
  const day = 1 + Math.floor(rng() * 28);
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/** A syntactically valid CNPJ (14 digits, correct check digits) from its first 12 digits. */
export function cnpjFrom(base12) {
  const digits = base12.split("").map(Number);
  for (const weights of [[5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]]) {
    const sum = digits.reduce((acc, n, i) => acc + n * weights[i], 0);
    const rest = sum % 11;
    digits.push(rest < 2 ? 0 : 11 - rest);
  }
  return digits.join("");
}

export const randomCnpj = (rng) => cnpjFrom(`${String(Math.floor(rng() * 1e8)).padStart(8, "0")}0001`);

const WEEK = ["mon", "tue", "wed", "thu", "fri"];
const hours = (open, close, satClose) => ({
  ...Object.fromEntries(WEEK.map((d) => [d, [[open, close]]])),
  ...(satClose ? { sat: [[open, satClose]] } : {}),
});

/**
 * The six fictitious partner stores. `schools` maps a school key to the status of its partnership;
 * `offers` are the benefits created for each ACTIVE partnership. `weight` drives how often the store
 * shows up in the usage history.
 */
export const DEMO_STORES = [
  {
    key: "cafe", tradeName: "Café Aroma", legalName: "Aroma Cafés Especiais Ltda", category: "cafeteria", avgTicket: 28, weight: 5,
    description: "Cafeteria de bairro com grãos de pequenos produtores, salgados assados na hora e espaço para estudar com wi-fi gratuito.",
    phone: "+551130010001", whatsapp: "+5511930010001", instagram: "cafearoma.sp", website: "https://www.cafearoma.example",
    locations: [{ label: "Unidade Centro", address: "Rua das Palmeiras", number: "120", neighborhood: "Centro", postalCode: "01010010", lat: -23.5489, lng: -46.6388, hours: hours("07:30", "20:00", "14:00") }],
    schools: { centro: "active", jardins: "active" },
    // Order matters (D122): the counter lists offers by creation time and shows the first refusal. The
    // unlimited offer is for students only, so the employee of the "limite atingido" case has every offer red.
    offers: [
      { title: "10% em todo o cardápio", description: "Desconto em cafés, salgados e doces para alunos, sem limite de uso.", offerType: "permanente", discountType: "percent", discountValue: 10, limitRule: "unlimited", audience: "alunos" },
      { title: "Combo café e salgado com 15% off", description: "Um combo por dia para alunos e funcionários.", offerType: "permanente", discountType: "percent", discountValue: 15, limitRule: "per_day", audience: "todos" },
      { title: "Café grátis no mês do aniversário", description: "Um café coado ou espresso por nossa conta, uma vez por ano, no seu mês de aniversário.", offerType: "aniversario", discountType: "gift", discountValue: null, limitRule: "per_year", audience: "todos" },
      { title: "Café grátis na primeira visita", description: "Um café coado ou espresso por nossa conta na sua primeira visita.", offerType: "primeira_visita", discountType: "gift", discountValue: null, limitRule: "once_ever", audience: "todos" },
    ],
  },
  {
    key: "livraria", tradeName: "Livraria Página Viva", legalName: "Página Viva Comércio de Livros Ltda", category: "livraria", avgTicket: 85, weight: 3,
    description: "Livros didáticos, literatura em inglês e espanhol, papelaria criativa e encomendas com entrega em até três dias úteis.",
    phone: "+551130020002", whatsapp: "+5511930020002", instagram: "paginaviva", website: "https://www.paginaviva.example",
    locations: [{ label: "Loja Jardins", address: "Alameda dos Ipês", number: "455", neighborhood: "Jardins", postalCode: "01420001", lat: -23.5617, lng: -46.6559, hours: hours("09:00", "19:00", "13:00") }],
    schools: { centro: "active", jardins: "active" },
    offers: [{ title: "15% em livros e papelaria", description: "Vale para toda a loja, exceto livros em promoção.", offerType: "permanente", discountType: "percent", discountValue: 15, limitRule: "per_day" }],
  },
  {
    key: "burger", tradeName: "Hamburgueria Brasa Viva", legalName: "Brasa Viva Alimentos Ltda", category: "alimentacao", avgTicket: 52, weight: 5,
    description: "Hambúrgueres artesanais, porções para dividir e opções vegetarianas. Almoço executivo de segunda a sexta.",
    phone: "+551130030003", whatsapp: "+5511930030003", instagram: "brasaviva.burger", website: "https://www.brasaviva.example",
    locations: [{ label: "Unidade Paulista", address: "Avenida Paulista", number: "900", complement: "Loja 3", neighborhood: "Bela Vista", postalCode: "01310100", lat: -23.5613, lng: -46.6565, hours: hours("11:00", "22:00", "23:00") }],
    schools: { centro: "active", jardins: "active" },
    offers: [{ title: "10% em lanches", description: "Desconto em qualquer lanche do cardápio, no salão ou para viagem.", offerType: "permanente", discountType: "percent", discountValue: 10, limitRule: "per_day" }],
  },
  {
    key: "academia", tradeName: "Academia Movimento Fit", legalName: "Movimento Fit Esportes Ltda", category: "academia", avgTicket: 120, weight: 2,
    description: "Musculação, aulas coletivas e avaliação física. Planos mensais sem fidelidade e vestiário com armários.",
    phone: "+551130040004", whatsapp: "+5511930040004", instagram: "movimentofit", website: "https://www.movimentofit.example",
    locations: [{ label: "Unidade Vila Mariana", address: "Rua Vergueiro", number: "2100", neighborhood: "Vila Mariana", postalCode: "04101000", lat: -23.5896, lng: -46.6359, hours: hours("06:00", "22:00", "16:00") }],
    schools: { centro: "active", jardins: "pending" },
    offers: [
      { title: "Inscrição grátis", description: "Sem taxa de matrícula para quem apresentar a carteirinha.", offerType: "permanente", discountType: "gift", discountValue: null, limitRule: "once_ever" },
      { title: "20% na mensalidade", description: "Desconto no plano mensal durante os três primeiros meses.", offerType: "permanente", discountType: "percent", discountValue: 20, limitRule: "per_month" },
    ],
  },
  {
    key: "studio", tradeName: "Studio Bella Cabelo", legalName: "Bella Estética e Cabelo Ltda", category: "beleza", avgTicket: 140, weight: 2,
    description: "Corte, coloração, escova e manicure em ambiente tranquilo. Atendimento com hora marcada pelo WhatsApp.",
    phone: "+551130050005", whatsapp: "+5511930050005", instagram: "studiobella.sp", website: "https://www.studiobella.example",
    locations: [{ label: "Studio Jardins", address: "Rua Oscar Freire", number: "310", complement: "Sala 12", neighborhood: "Jardins", postalCode: "01426001", lat: -23.5629, lng: -46.6692, hours: hours("09:00", "19:00", "17:00") }],
    schools: { centro: "active", jardins: "active" },
    offers: [{ title: "R$ 20 de desconto em qualquer serviço", description: "Vale para corte, coloração, escova e manicure.", offerType: "permanente", discountType: "fixed", discountValue: 20, limitRule: "per_month" }],
  },
  {
    key: "cinema", tradeName: "Cinema Aurora", legalName: "Aurora Entretenimento Ltda", category: "cultura", avgTicket: 36, weight: 3,
    description: "Sala de cinema independente com sessões legendadas, debates depois do filme e pipoca artesanal.",
    phone: "+551130060006", whatsapp: "+5511930060006", instagram: "cinemaaurora", website: "https://www.cinemaaurora.example",
    locations: [{ label: "Sala Consolação", address: "Rua Augusta", number: "1500", neighborhood: "Consolação", postalCode: "01304001", lat: -23.5535, lng: -46.6547, hours: { ...hours("13:00", "22:30", "22:30"), sun: [["13:00", "21:00"]] } }],
    schools: { centro: "active", jardins: "active" },
    offers: [{ title: "Ingresso com 30% de desconto", description: "Todas as sessões, de segunda a domingo.", offerType: "permanente", discountType: "percent", discountValue: 30, limitRule: "per_week" }],
  },
];

/** What one use is worth, mirroring src/modules/counter/domain/savings.ts (centavos). */
export function savingCents({ discountType, discountValue, purchaseCents, avgTicketCents }) {
  const base = purchaseCents && purchaseCents > 0 ? purchaseCents : avgTicketCents;
  if (discountValue === null || !base || discountType === "gift" || discountType === "combo") return 0;
  if (discountType === "percent") return Math.round((base * Number(discountValue)) / 100);
  return Math.min(Math.round(Number(discountValue) * 100), base);
}

const money = (cents) => (cents / 100).toFixed(2);

function weightedIndex(weights, rng) {
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i += 1) {
    r -= weights[i];
    if (r < 0) return i;
  }
  return weights.length - 1;
}

/** Minutes after local midnight: a lunch peak, an afternoon tail and a quiet morning. */
function minuteOfDay(rng) {
  const band = rng();
  if (band < 0.5) return 690 + Math.floor(rng() * 150);
  if (band < 0.9) return 840 + Math.floor(rng() * 360);
  return 480 + Math.floor(rng() * 210);
}

// Days that must separate two uses of the same offer by the same person, per limit rule.
const MIN_GAP_DAYS = { once_ever: Infinity, per_year: 365, per_semester: 180, per_month: 31, per_week: 7, per_day: 1 };
const DENIALS = ["limite_atingido", "fora_do_horario", "foto_pendente"];
const CANCEL_REASONS = ["Compra não concluída", "Cliente desistiu do pedido", "Lançamento em duplicidade"];

/**
 * Plans up to `count` counter events over the last `windowDays` days. Pure: it holds only "days ago"
 * and minutes; the seed turns `days_ago`/`minutes`/`ago_minutes` into timestamps INSIDE SQL.
 * The limit rule of each offer is respected (same person, same offer: never closer than the rule allows).
 *
 * @param {{ stores: Array<{partnerId:string, locationId:string, staffIds:string[], avgTicket:number, weight:number,
 *           offers: Array<{schoolId:string, benefitId:string, discountType:string, discountValue:number|null, limitRule:string, offerType?:string, audience?:string}>}>,
 *           members: Array<{id:string, schoolId:string, kind:string, code:string, weight:number}>,
 *           count: number, rng: () => number, windowDays?: number, todayDow?: number }} input
 */
export function planRedemptions({ stores, members, count, rng, windowDays = 60, todayDow = new Date().getUTCDay() }) {
  const rows = [];
  const used = new Map();
  const dayWeights = Array.from({ length: windowDays }, (_, d) => {
    const dow = (((todayDow - d) % 7) + 7) % 7;
    return (1 + (windowDays - d) / windowDays) * (dow === 0 || dow === 6 ? 0.45 : 1);
  });
  const membersBySchool = new Map();
  for (const m of members) membersBySchool.set(m.schoolId, [...(membersBySchool.get(m.schoolId) ?? []), m]);

  let attempts = 0;
  while (rows.length < count && attempts < count * 20) {
    attempts += 1;
    const store = stores[weightedIndex(stores.map((s) => s.weight), rng)];
    const offer = store.offers[Math.floor(rng() * store.offers.length)];
    // The birthday offer only exists in the member's birthday month, so the random history never uses it.
    if (offer.offerType === "aniversario") continue;
    const pool = membersBySchool.get(offer.schoolId) ?? [];
    if (pool.length === 0) continue;
    const member = pool[weightedIndex(pool.map((m) => m.weight), rng)];
    if (offer.audience === "alunos" && member.kind === "employee") continue;
    const daysAgo = weightedIndex(dayWeights, rng);
    const roll = rng();
    const status = daysAgo >= 1 && roll < 0.03 ? "cancelled" : roll < 0.09 ? "denied" : "approved";
    if (status !== "denied") {
      const key = `${member.id}|${offer.benefitId}`;
      const days = used.get(key) ?? [];
      const gap = MIN_GAP_DAYS[offer.limitRule] ?? 1;
      if (days.some((d) => Math.abs(d - daysAgo) < gap)) continue;
      used.set(key, [...days, daysAgo]);
    }
    const avgTicketCents = Math.round(store.avgTicket * 100);
    const typed = rng() < 0.55;
    const purchaseCents = typed ? Math.round(avgTicketCents * (0.6 + rng())) : null;
    const saved = status === "denied" ? 0 : savingCents({ discountType: offer.discountType, discountValue: offer.discountValue, purchaseCents, avgTicketCents });
    rows.push({
      school_id: offer.schoolId,
      partner_id: store.partnerId,
      location_id: store.locationId,
      benefit_id: offer.benefitId,
      member_id: member.id,
      member_kind: member.kind,
      member_code: member.code,
      staff_id: store.staffIds[Math.floor(rng() * store.staffIds.length)],
      method: rng() < 0.7 ? "cpf" : "member_code",
      status,
      deny_reason: status === "denied" ? pick(DENIALS, rng) : null,
      purchase_amount: status === "denied" || purchaseCents === null ? null : money(purchaseCents),
      discount_amount: money(saved),
      saved_amount: money(saved),
      value_mode: status === "denied" ? null : typed ? "real" : "estimated",
      photo_confirmed: status !== "denied",
      cancel_reason: status === "cancelled" ? pick(CANCEL_REASONS, rng) : null,
      days_ago: daysAgo,
      minutes: minuteOfDay(rng),
      ago_minutes: 20 + Math.floor(rng() * 280),
    });
  }
  return rows;
}

/**
 * D122: the eight fixed counter cases at "Escola Horizonte Centro" (the CPFs live in demo-cases.mjs, shared with
 * the app). `photo` is the current photo of the card; `fix` names the SQL adjustment the seed applies to the
 * dates (computed in SQL, never through JS dates).
 */
export const CASE_PEOPLE = {
  aceitar: { name: "Bruno Almeida Costa", kind: "student", status: "active", photo: "approved", persona: "aluno" },
  cancelada: { name: "Diego Ferraz Nunes", kind: "student", status: "cancelled", photo: "approved" },
  vencida: { name: "Helena Prado Vasconcelos", kind: "student", status: "active", photo: "approved", fix: "expired" },
  suspenso: { name: "Tiago Barros Lacerda", kind: "student", status: "suspended", photo: "approved" },
  limite: { name: "Renata Campos Pires", kind: "employee", status: "active", photo: "approved", usedToday: true },
  foto: { name: "Otávio Mendes Braga", kind: "student", status: "active", photo: "pending" },
  aniversario: { name: "Sabrina Teles Quintana", kind: "student", status: "active", photo: "approved", fix: "birthday" },
  primeira: { name: "Gustavo Lopes Andrade", kind: "student", status: "active", photo: "approved" },
};
