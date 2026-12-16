/**
 * TESTE DA EVOLUÇÃO ANUAL (DTM G0134 + Manutenção %) E DA IDENTIDADE DE MÁQUINA — puro.
 *
 *   npm run test:pc-factory-annual
 *
 * Cobre a regra obrigatória da média ponderada pelo TO (84,29%, não 70%), os 12 meses
 * sempre presentes, os cenários A–E de mês, a comparação com a meta pelo valor completo
 * e a resolução de aliases (sem correspondência aproximada).
 */
import { PC_FACTORY_DTM_TARGET } from "../src/constants/pc-factory-targets";
import { PC_FACTORY_RESOURCE_IDENTITIES } from "../src/config/pc-factory-resource-aliases";
import {
  buildAnnualEvolution,
  calculateDtmPercent,
  calculateMaintenanceSharePercent,
  compareWithTarget,
  resolveDefaultAnnualYear,
  type AnnualMonthInput
} from "../src/utils/pc-factory-annual-evolution";
import {
  expandPcFactoryResourceNames,
  matchStoredResourceNames,
  resolvePcFactoryResource
} from "../src/utils/pc-factory-resource-identity";

let failures = 0;

function check(label: string, ok: boolean, detail = "") {
  if (ok) console.log(`  ✓ ${label}`);
  else {
    failures += 1;
    console.log(`  ✗ ${label}${detail ? ` — ${detail}` : ""}`);
  }
}

function near(actual: number | null, expected: number, tolerance = 0.005): boolean {
  return actual !== null && Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance;
}

function month(month: number, partial: Partial<AnnualMonthInput>): AnnualMonthInput {
  return { month, records: 10, openRecords: 0, toHours: 0, tmHours: 0, agHours: 0, repairEvents: 0, waitingEvents: 0, ...partial };
}

/** "Hoje" fixo em dez/2026: todos os meses de 2026 já começaram. */
const NOW = new Date("2026-12-16T12:00:00Z");

console.log("\n=== META CENTRAL ===");
check("PC_FACTORY_DTM_TARGET = 90", PC_FACTORY_DTM_TARGET === 90);

console.log("\n=== EXEMPLO OBRIGATÓRIO: MÉDIA PONDERADA PELO TO ===");
// Jan: TO 600 h, DTM 90% → perda 60 h. Fev: TO 100 h, DTM 50% → perda 50 h.
const ponderado = buildAnnualEvolution(2026, [month(1, { toHours: 600, tmHours: 60 }), month(2, { toHours: 100, tmHours: 30, agHours: 20 })], NOW);
check("Jan DTM = 90%", near(ponderado.months[0].dtmPercent, 90));
check("Fev DTM = 50%", near(ponderado.months[1].dtmPercent, 50));
check(
  "DTM anual = (540 + 50) / 700 = 84,29% (não 70%)",
  near(ponderado.summary.dtmPercent, (590 / 700) * 100, 1e-9) && ponderado.summary.dtmPercent!.toFixed(2) === "84.29",
  `obtido ${ponderado.summary.dtmPercent}`
);
check("Média simples (70%) NÃO é o resultado", !near(ponderado.summary.dtmPercent, 70, 0.5));
check("TO anual = 700 h", ponderado.summary.toHours === 700);
check("2 meses válidos, ano incompleto", ponderado.summary.validMonths === 2 && !ponderado.summary.isComplete);

console.log("\n=== 12 MESES SEMPRE PRESENTES ===");
const vazio = buildAnnualEvolution(2026, [], NOW);
check("12 pontos mesmo sem nenhum dado", vazio.months.length === 12);
check("Rótulos Jan..Dez", vazio.months.map((m) => m.label).join(",") === "Jan,Fev,Mar,Abr,Mai,Jun,Jul,Ago,Set,Out,Nov,Dez");
check("Períodos 2026-01..2026-12", vazio.months[0].period === "2026-01" && vazio.months[11].period === "2026-12");
check("Sem dados → DTM anual null (nunca 0% nem 100%)", vazio.summary.dtmPercent === null && vazio.summary.validMonths === 0);

console.log("\n=== CENÁRIOS DE MÊS (A–E) ===");
const cenarios = buildAnnualEvolution(
  2026,
  [
    month(1, { toHours: 600 }), // A
    month(2, { toHours: 600, agHours: 30, waitingEvents: 2 }), // B
    // C: março sem registro
    month(4, { records: 5, toHours: 0 }), // D
    month(5, { records: 3, openRecords: 3 }) // E
  ],
  NOW
);
const [a, b, c, d, e] = cenarios.months;
check("A: TO sem manutenção nem espera → Manutenção 0% e DTM 100%", a.status === "VALIDO" && a.maintenancePercent === 0 && a.dtmPercent === 100);
check("B: só espera → Manutenção 0% e DTM desconta Ag (95%)", b.status === "VALIDO" && b.maintenancePercent === 0 && near(b.dtmPercent, 95));
check("C: sem registros → SEM_DADOS, DTM null", c.status === "SEM_DADOS" && c.dtmPercent === null && c.maintenancePercent === null);
check("D: registros com TO = 0 → SEM_BASE, DTM null", d.status === "SEM_BASE" && d.dtmPercent === null);
check("E: só registros sem término → SEM_EVENTOS_ENCERRADOS, DTM null", e.status === "SEM_EVENTOS_ENCERRADOS" && e.dtmPercent === null);
check("C, D e E não contam como abaixo da meta", cenarios.summary.validMonths === 2 && cenarios.summary.monthsBelowTarget === 0);
check("DTM acumulada só dos válidos: (1200 − 30) / 1200 = 97,5%", near(cenarios.summary.dtmPercent, 97.5));

console.log("\n=== MESES FUTUROS ===");
const emAndamento = buildAnnualEvolution(2026, [month(1, { toHours: 600, tmHours: 6 })], new Date("2026-03-10T00:00:00Z"));
check("Abr..Dez de um ano em andamento = FUTURO", emAndamento.months.slice(3).every((m) => m.status === "FUTURO"));
check("Fev/Mar sem dados = SEM_DADOS (não FUTURO)", emAndamento.months[1].status === "SEM_DADOS" && emAndamento.months[2].status === "SEM_DADOS");
check("Futuros não entram no denominador do ano", emAndamento.summary.validMonths === 1 && near(emAndamento.summary.dtmPercent, 99));

const dozeMeses = Array.from({ length: 12 }, (_, i) => month(i + 1, { toHours: 500, tmHours: 5 }));
check("12 meses válidos em ano EM ANDAMENTO → acumulada, não média", !buildAnnualEvolution(2026, dozeMeses, NOW).summary.isComplete);
check("12 meses válidos em ano ENCERRADO → média anual", buildAnnualEvolution(2025, dozeMeses, NOW).summary.isComplete);

console.log("\n=== MANUTENÇÃO (%) = TM / TO — NÃO 100 − DTM ===");
check("TO 600 h, TM 60 h → 10,00%", near(calculateMaintenanceSharePercent(600, 60), 10));
const ref = buildAnnualEvolution(2026, [month(9, { toHours: 601.6, tmHours: 39.6, agHours: 49.31, repairEvents: 9 })], NOW).months[8];
check("Referência MF04 set/2026: Manutenção 6,58%", ref.maintenancePercent!.toFixed(2) === "6.58", `obtido ${ref.maintenancePercent}`);
check("Referência MF04 set/2026: DTM 85,22%", ref.dtmPercent!.toFixed(2) === "85.22", `obtido ${ref.dtmPercent}`);
check("Referência: desvio −4,78 p.p., abaixo da meta", ref.targetStatus === "ABAIXO" && ref.deviationPp!.toFixed(2) === "-4.78");
check("Manutenção ≠ 100 − DTM quando há Ag", !near(ref.maintenancePercent, 100 - ref.dtmPercent!, 0.01));
check("TO = 0 → Manutenção null (nunca NaN)", calculateMaintenanceSharePercent(0, 5) === null);
check("DTM delega ao motor G0134 (TO 0 → null)", calculateDtmPercent(0, 0, 0) === null);

console.log("\n=== META: VALOR COMPLETO, NÃO ARREDONDADO ===");
check("89,996% é ABAIXO (apesar de exibir 90,00%)", compareWithTarget(89.996)?.status === "ABAIXO");
check("90% exato é NA_META", compareWithTarget(90)?.status === "NA_META" && compareWithTarget(90)?.deviationPp === 0);
check("96,84% → +6,84 p.p.", compareWithTarget(96.84)!.deviationPp.toFixed(2) === "6.84");
const borda = buildAnnualEvolution(2026, [month(1, { toHours: 1000, tmHours: 100.04 }), month(2, { toHours: 100 })], NOW);
check("Mês com 89,996% não conta na meta; 100% conta", borda.summary.monthsOnTarget === 1 && borda.summary.monthsBelowTarget === 1);

console.log("\n=== ANO PADRÃO DO GRÁFICO ===");
check("Usa o ano do filtro de período", resolveDefaultAnnualYear([2026, 2025], { startDate: "2025-03-01" }) === 2025);
check("Só data final → ano dela", resolveDefaultAnnualYear([2026], { endDate: "2024-12-31" }) === 2024);
check("Sem período → ano mais recente com dados", resolveDefaultAnnualYear([2025, 2026, 2024], {}) === 2026);

console.log("\n=== IDENTIDADE DE MÁQUINA (aliases validados) ===");
const porCodigo = resolvePcFactoryResource("MF01-G07");
const porNome = resolvePcFactoryResource("Multifio 01 - Gasp");
check("Código e descrição resolvem para a mesma chave", porCodigo.key === "MF01-G07" && porNome.key === "MF01-G07");
check("Nomes consultados = código + nome antigo", porCodigo.names.join("|") === "MF01-G07|Multifio 01 - Gasp");
check("Rótulo 'MF01-G07 · Multifio 01 - Gasp'", porCodigo.label === "MF01-G07 · Multifio 01 - Gasp");
check("Espaços e caixa tolerados", resolvePcFactoryResource("  mf01-g07 ").key === "MF01-G07");
check("Grafia de origem 'Multfio 02 - Gasp' → MF02-G07", resolvePcFactoryResource("Multfio 02 - Gasp").key === "MF02-G07");
check("MF04-G07 ↔ Multifio 04 - BM", resolvePcFactoryResource("MF04-G07").names.includes("Multifio 04 - BM"));
check("SEM aproximação: 'Multifio 1 - Gasp' não é MF01", resolvePcFactoryResource("Multifio 1 - Gasp").code === null);
check("SEM aproximação: 'MF01-G03' não é MF01-G07", resolvePcFactoryResource("MF01-G03").code === null);
check("Nome fora do cadastro passa intacto", resolvePcFactoryResource("LV01-G03").names.join() === "LV01-G03");
check("Pares pendentes não ativados (BF01-PTB)", resolvePcFactoryResource("BF01-PTB").names.join() === "BF01-PTB");
const expandido = expandPcFactoryResourceNames(["MF01-G07", "Multifio 01 - Gasp", "LV01-G03"]);
check("Expansão sem duplicidade", expandido.length === 3 && new Set(expandido).size === 3, expandido.join(", "));
check(
  "Casa com nomes gravados com espaço/caixa diferentes",
  matchStoredResourceNames(porCodigo, ["MF01-G07", "multifio 01 -  gasp", "MF02-G07"]).length === 2
);
const todasAsChaves = PC_FACTORY_RESOURCE_IDENTITIES.flatMap((identity) => [identity.code, ...identity.aliases].map((n) => n.toLowerCase()));
check("Nenhum alias em duas máquinas", new Set(todasAsChaves).size === todasAsChaves.length);

console.log(failures === 0 ? "\nTodos os testes passaram.\n" : `\n${failures} teste(s) falharam.\n`);
process.exit(failures === 0 ? 0 : 1);
