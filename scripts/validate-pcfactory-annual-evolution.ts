/**
 * VALIDAÇÃO DA EVOLUÇÃO ANUAL CONTRA O BANCO REAL — somente leitura.
 *
 *   npm run validate:pc-factory-annual -- [--year 2026] [MF01-G07 LV01-G03 ...]
 *
 * Para cada máquina: os meses que o gráfico mostrava ANTES (filtro exato por um único
 * resourceName, como era) e DEPOIS (identidade resolvida), a tabela mensal TO/TM/Ag/
 * Manutenção %/DTM %, o acumulado do ano e a checagem de duplicidade entre nomes.
 * Nenhuma linha é escrita.
 */
import { prisma } from "../src/lib/prisma";

// O service usa `cache()` do React; fora do Next ela vira identidade.
const react = require("react") as { cache?: <T>(fn: T) => T };
if (typeof react.cache !== "function") react.cache = (fn) => fn;

const DEFAULT_MACHINES = ["MF01-G07", "MF02-G07", "MF04-G07", "LV01-G03", "LV02-G03"];

function pt(value: number | null, decimals = 2): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return value.toLocaleString("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

async function main() {
  const { getPcFactoryAnnualEvolution } = await import("../src/services/pc-factory.service");
  const args = process.argv.slice(2);
  const yearIndex = args.indexOf("--year");
  const year = yearIndex >= 0 ? Number(args[yearIndex + 1]) : undefined;
  const machines = args.filter((arg, index) => !arg.startsWith("--") && index !== yearIndex + 1);
  let problems = 0;

  for (const machine of machines.length ? machines : DEFAULT_MACHINES) {
    const data = await getPcFactoryAnnualEvolution({ resource: machine, year });
    console.log(`\n================ ${data.resource.label} · ${data.year} ================`);
    console.log(`Nomes gravados na série: ${data.resource.names.map((n) => JSON.stringify(n)).join(", ")}`);
    console.log(`Anos disponíveis: ${data.availableYears.join(", ") || "—"} · eventos duplicados ignorados: ${data.duplicatesIgnored}`);

    // ANTES: o filtro era `resourceName in [valor selecionado]` e a série só criava os
    // meses encontrados.
    const before = await prisma.pcFactoryRecord.findMany({
      where: {
        resourceName: machine,
        startDateTime: { gte: new Date(Date.UTC(data.year, 0, 1)), lt: new Date(Date.UTC(data.year + 1, 0, 1)) }
      },
      select: { startDateTime: true },
      distinct: ["startDateTime"]
    });
    const beforeMonths = Array.from(new Set(before.map((r) => r.startDateTime!.getUTCMonth()))).sort((a, b) => a - b);
    const labels = data.months.map((m) => m.label);
    console.log(`Meses ANTES da correção: ${beforeMonths.map((m) => labels[m]).join(", ") || "nenhum"}`);
    console.log(`Meses DEPOIS (com dado válido): ${data.months.filter((m) => m.status === "VALIDO").map((m) => m.label).join(", ") || "nenhum"}`);

    console.log("\nMês | Eventos | TO (h) | TM (h) | Ag (h) | Manutenção % | DTM % | Meta | Situação");
    for (const m of data.months) {
      const situacao =
        m.status === "VALIDO" ? (m.targetStatus === "ABAIXO" ? "abaixo" : "na meta") : m.status.toLowerCase().replace(/_/g, " ");
      console.log(
        [m.label, m.records, pt(m.toHours), pt(m.tmHours), pt(m.agHours), pt(m.maintenancePercent), pt(m.dtmPercent), pt(data.summary.target), situacao].join(" | ")
      );
    }
    const s = data.summary;
    console.log(
      `\n${s.isComplete ? "DTM média anual" : "DTM acumulada no ano"}: ${pt(s.dtmPercent)}% · Manutenção anual: ${pt(s.maintenancePercent)}% · ` +
        `desvio ${pt(s.deviationPp)} p.p. · meses na meta ${s.monthsOnTarget} de ${s.validMonths} · abaixo ${s.monthsBelowTarget}`
    );

    // Duplicidade: mesmo instante de início e status sob nomes diferentes da máquina.
    if (data.resource.names.length > 1) {
      const overlap = await prisma.$queryRaw<Array<{ n: number }>>`
        SELECT count(*)::int AS n FROM "PcFactoryRecord" a
        JOIN "PcFactoryRecord" b ON a."startDateTime" < b."endDateTime" AND b."startDateTime" < a."endDateTime"
          AND a."resourceName" < b."resourceName"
        WHERE a."resourceName" IN (${data.resource.names[0]}, ${data.resource.names[1]})
          AND b."resourceName" IN (${data.resource.names[0]}, ${data.resource.names[1]})`;
      const n = overlap[0]?.n ?? 0;
      console.log(`Eventos sobrepostos no tempo entre os nomes: ${n}`);
      if (n > 0) problems += 1;
    }
    if (data.months.length !== 12) problems += 1;
  }

  console.log(problems === 0 ? "\nValidação OK.\n" : `\n${problems} problema(s) encontrados.\n`);
  process.exitCode = problems === 0 ? 0 : 1;
}

main().finally(() => prisma.$disconnect());
