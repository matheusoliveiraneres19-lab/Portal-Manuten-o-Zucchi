/**
 * EVOLUÇÃO ANUAL DE UMA MÁQUINA — Manutenção (%) e DTM G0134 (%) mês a mês.
 *
 *     DTM (%)        = (TO − TM − Ag) / TO × 100     ← calculateMachineG0134Availability
 *     Manutenção (%) = TM / TO × 100
 *
 *   TO = Tempo Operacional (G0134.LOADTIME = Carga − Setup)
 *   TM = Tempo de Manutenção (Mecânica + Elétrica + Automação + Planejada + Terceiros)
 *   Ag = Tempo Aguardando Manutenção, SEMPRE separado de TM
 *
 * Manutenção (%) NÃO é 100 − DTM: a DTM também desconta o Ag.
 *
 * A DTM do ANO é ponderada pelo Tempo Operacional — soma TO, TM e Ag dos meses válidos e
 * aplica a fórmula UMA vez. Nunca a média simples dos percentuais mensais: com jan
 * (TO 600 h, DTM 90%) e fev (TO 100 h, DTM 50%) a média simples daria 70% e o correto é
 * (540 + 50) / 700 = 84,29%.
 *
 * Precisão integral em todo o cálculo; arredondar é papel de quem exibe.
 *
 * Puro: sem Prisma, sem React. As horas chegam já somadas por mês pelo service.
 */
import { PC_FACTORY_DTM_TARGET } from "@/constants/pc-factory-targets";
import { calculateMachineG0134Availability } from "@/utils/pc-factory-normalizer";

export const ANNUAL_MONTH_LABELS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"] as const;

export const ANNUAL_MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro"
] as const;

/**
 * Situação de cada mês. Só VALIDO tem DTM; os demais NUNCA viram 0% nem 100%:
 *
 *  VALIDO                  existe TO > 0 (com ou sem manutenção/espera — cenários A e B)
 *  SEM_DADOS               nenhum registro no mês (cenário C)
 *  SEM_BASE                há eventos encerrados, mas TO = 0 (cenário D)
 *  SEM_EVENTOS_ENCERRADOS  só registros sem término (cenário E)
 *  FUTURO                  o mês ainda não começou
 */
export type AnnualMonthStatus = "VALIDO" | "SEM_DADOS" | "SEM_BASE" | "SEM_EVENTOS_ENCERRADOS" | "FUTURO";

export type TargetStatus = "ACIMA" | "NA_META" | "ABAIXO";

/** Horas e contagens de UM mês da máquina, já somadas pelo service. */
export type AnnualMonthInput = {
  /** 1..12 */
  month: number;
  /** Registros com início no mês, encerrados ou não. */
  records: number;
  /** Registros sem término (ficam fora das horas, regra MEASURABLE_DURATION). */
  openRecords: number;
  toHours: number;
  tmHours: number;
  agHours: number;
  /** Eventos corretivos (Mecânica, Elétrica, Automação, Terceiros). */
  repairEvents: number;
  waitingEvents: number;
};

export type AnnualMonthPoint = {
  month: number;
  /** "2026-01" */
  period: string;
  /** "Jan" */
  label: string;
  status: AnnualMonthStatus;
  records: number;
  openRecords: number;
  toHours: number;
  tmHours: number;
  agHours: number;
  repairEvents: number;
  waitingEvents: number;
  /** TM / TO × 100, precisão integral; null fora de VALIDO. */
  maintenancePercent: number | null;
  /** DTM G0134 precisão integral; null fora de VALIDO. */
  dtmPercent: number | null;
  targetStatus: TargetStatus | null;
  /** DTM − meta em pontos percentuais, precisão integral. */
  deviationPp: number | null;
};

export type AnnualSummary = {
  target: number;
  toHours: number;
  tmHours: number;
  agHours: number;
  /** DTM acumulada no ano, ponderada pelo TO. */
  dtmPercent: number | null;
  maintenancePercent: number | null;
  targetStatus: TargetStatus | null;
  deviationPp: number | null;
  validMonths: number;
  monthsOnTarget: number;
  monthsBelowTarget: number;
  /** Ano encerrado E 12 meses válidos → "DTM MÉDIA ANUAL"; senão "DTM ACUMULADA NO ANO". */
  isComplete: boolean;
};

/** Manutenção (%) = TM / TO × 100. null sem TO; nunca NaN/Infinity. */
export function calculateMaintenanceSharePercent(toHours: number, tmHours: number): number | null {
  if (!Number.isFinite(toHours) || toHours <= 0) return null;
  const tm = Number.isFinite(tmHours) && tmHours > 0 ? tmHours : 0;
  return Math.max(0, Math.min(100, (tm / toHours) * 100));
}

/** DTM G0134 (precisão integral) — delega ao motor existente; nenhuma fórmula nova. */
export function calculateDtmPercent(toHours: number, tmHours: number, agHours: number): number | null {
  return calculateMachineG0134Availability({
    loadTimeHours: toHours,
    maintenanceHours: tmHours,
    waitingMaintenanceHours: agHours
  }).availabilityPercentExact;
}

/** Compara o valor COMPLETO (antes de arredondar) com a meta. */
export function compareWithTarget(
  value: number | null,
  target: number = PC_FACTORY_DTM_TARGET
): { status: TargetStatus; deviationPp: number } | null {
  if (value === null || !Number.isFinite(value)) return null;
  const deviationPp = value - target;
  return { status: deviationPp > 0 ? "ACIMA" : deviationPp < 0 ? "ABAIXO" : "NA_META", deviationPp };
}

function monthStatus(input: AnnualMonthInput | undefined, isFuture: boolean): AnnualMonthStatus {
  if (!input || input.records <= 0) return isFuture ? "FUTURO" : "SEM_DADOS";
  if (input.records - input.openRecords <= 0) return "SEM_EVENTOS_ENCERRADOS";
  if (!(input.toHours > 0)) return "SEM_BASE";
  return "VALIDO";
}

/**
 * Monta SEMPRE os 12 meses do ano e preenche com o que veio do banco. `now` decide o
 * que é mês futuro (injetável para teste).
 */
export function buildAnnualEvolution(
  year: number,
  inputs: readonly AnnualMonthInput[],
  now: Date = new Date(),
  target: number = PC_FACTORY_DTM_TARGET
): { months: AnnualMonthPoint[]; summary: AnnualSummary } {
  const byMonth = new Map(inputs.map((input) => [input.month, input]));
  const currentMonthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);

  const months: AnnualMonthPoint[] = ANNUAL_MONTH_LABELS.map((label, index) => {
    const month = index + 1;
    const input = byMonth.get(month);
    const isFuture = Date.UTC(year, index, 1) > currentMonthStart;
    const status = monthStatus(input, isFuture);
    const valid = status === "VALIDO";
    const dtmPercent = valid && input ? calculateDtmPercent(input.toHours, input.tmHours, input.agHours) : null;
    const comparison = compareWithTarget(dtmPercent, target);

    return {
      month,
      period: `${year}-${String(month).padStart(2, "0")}`,
      label,
      status,
      records: input?.records ?? 0,
      openRecords: input?.openRecords ?? 0,
      toHours: input?.toHours ?? 0,
      tmHours: input?.tmHours ?? 0,
      agHours: input?.agHours ?? 0,
      repairEvents: input?.repairEvents ?? 0,
      waitingEvents: input?.waitingEvents ?? 0,
      maintenancePercent: valid && input ? calculateMaintenanceSharePercent(input.toHours, input.tmHours) : null,
      dtmPercent,
      targetStatus: comparison?.status ?? null,
      deviationPp: comparison?.deviationPp ?? null
    };
  });

  const yearClosed = Date.UTC(year + 1, 0, 1) <= now.getTime();
  return { months, summary: summarizeAnnual(months, target, yearClosed) };
}

/**
 * DTM do ano ponderada pelo TO: soma das horas dos meses VÁLIDOS, fórmula uma vez.
 * `yearClosed`: o ano já terminou? Ano em andamento nunca é "média anual", mesmo que
 * todos os meses já tenham algum dado.
 */
export function summarizeAnnual(
  months: readonly AnnualMonthPoint[],
  target: number = PC_FACTORY_DTM_TARGET,
  yearClosed = true
): AnnualSummary {
  const valid = months.filter((month) => month.status === "VALIDO");
  const toHours = valid.reduce((sum, month) => sum + month.toHours, 0);
  const tmHours = valid.reduce((sum, month) => sum + month.tmHours, 0);
  const agHours = valid.reduce((sum, month) => sum + month.agHours, 0);
  const dtmPercent = valid.length ? calculateDtmPercent(toHours, tmHours, agHours) : null;
  const comparison = compareWithTarget(dtmPercent, target);
  const monthsOnTarget = valid.filter((month) => month.dtmPercent !== null && month.dtmPercent >= target).length;

  return {
    target,
    toHours,
    tmHours,
    agHours,
    dtmPercent,
    maintenancePercent: valid.length ? calculateMaintenanceSharePercent(toHours, tmHours) : null,
    targetStatus: comparison?.status ?? null,
    deviationPp: comparison?.deviationPp ?? null,
    validMonths: valid.length,
    monthsOnTarget,
    monthsBelowTarget: valid.length - monthsOnTarget,
    isComplete: yearClosed && valid.length === 12
  };
}

/**
 * Ano padrão do gráfico: o do filtro de período, quando informado; senão o mais recente
 * com dados. Nunca altera o filtro — só escolhe o que o gráfico abre mostrando.
 */
export function resolveDefaultAnnualYear(
  availableYears: readonly number[],
  filter: { startDate?: string; endDate?: string },
  now: Date = new Date()
): number {
  const fromFilter = Number((filter.startDate || filter.endDate || "").slice(0, 4));
  if (Number.isInteger(fromFilter) && fromFilter > 1900) return fromFilter;
  return availableYears.length ? Math.max(...availableYears) : now.getUTCFullYear();
}
