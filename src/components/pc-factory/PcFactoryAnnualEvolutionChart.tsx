"use client";

import { useEffect, useRef, useState } from "react";
import { Bar, CartesianGrid, ComposedChart, LabelList, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TooltipProps } from "recharts";
import { PC_FACTORY_COLORS } from "@/constants/pc-factory-colors";
import { CHART_CHROME, GOLD, SEMANTIC } from "@/constants/theme";
import { FOCUS_RING } from "@/constants/interactive";
import type { PcFactoryAnnualEvolution, PcFactoryCalculationMode } from "@/types/pc-factory";
import type { AnnualMonthPoint, AnnualMonthStatus, TargetStatus } from "@/utils/pc-factory-annual-evolution";
import { ANNUAL_MONTH_NAMES } from "@/utils/pc-factory-annual-evolution";

type PcFactoryAnnualEvolutionChartProps = {
  initial: PcFactoryAnnualEvolution;
  mode: PcFactoryCalculationMode;
  /** Há filtro de período/status ativo na página? Só para avisar que o gráfico não o segue. */
  pageFiltersActive?: boolean;
  className?: string;
};

/* ------------------------------------------------------------------ */
/* Formatação pt-BR (só apresentação — nenhum cálculo de indicador)    */
/* ------------------------------------------------------------------ */

function formatNumber(value: number, decimals: number): string {
  return value.toLocaleString("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function formatPercent(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  return `${formatNumber(value, decimals)}%`;
}

function formatHours(value: number): string {
  return `${formatNumber(Number.isFinite(value) ? value : 0, 2)} h`;
}

/** "+6,84 p.p." / "−4,78 p.p." / "0,00 p.p." */
function formatPp(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${formatNumber(Math.abs(value), 2)} p.p.`;
}

const TARGET_TEXT: Record<TargetStatus, string> = {
  ACIMA: "Acima da meta",
  NA_META: "Na meta",
  ABAIXO: "Abaixo da meta"
};

const STATUS_TEXT: Record<Exclude<AnnualMonthStatus, "VALIDO">, string> = {
  SEM_DADOS: "Sem dados no mês.",
  SEM_BASE: "Sem base de cálculo: há registros, mas o Tempo Operacional é zero.",
  SEM_EVENTOS_ENCERRADOS: "Sem eventos encerrados: só há registros sem término.",
  FUTURO: "Mês ainda não iniciado."
};

/** Verde na meta ou acima; vermelho abaixo. Usa o valor completo, não o arredondado. */
function isOnTarget(point: { dtmPercent: number | null; targetStatus: TargetStatus | null }): boolean {
  return point.targetStatus === "ACIMA" || point.targetStatus === "NA_META";
}

/* ------------------------------------------------------------------ */
/* Componente                                                         */
/* ------------------------------------------------------------------ */

/**
 * EVOLUÇÃO ANUAL de UMA máquina: Manutenção (%) em barras, DTM G0134 (%) em linha e a
 * meta gerencial tracejada — os três no MESMO eixo de 0 a 100%. Sempre jan→dez; meses
 * sem base aparecem no eixo, mas não ganham barra, ponto nem ligação da linha.
 */
export function PcFactoryAnnualEvolutionChart({
  initial,
  mode,
  pageFiltersActive = false,
  className = ""
}: PcFactoryAnnualEvolutionChartProps) {
  const [data, setData] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);

  // Aplicar filtros (máquina, período, modo) entrega um `initial` novo: recomeça dele.
  useEffect(() => {
    requestRef.current += 1;
    setData(initial);
    setLoading(false);
    setError(null);
  }, [initial]);

  async function changeYear(year: number) {
    const request = ++requestRef.current;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ machine: data.resource.key, year: String(year), mode });
      const response = await fetch(`/api/pc-factory/annual-evolution?${params.toString()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const next = (await response.json()) as PcFactoryAnnualEvolution;
      if (request === requestRef.current) setData(next);
    } catch {
      if (request === requestRef.current) setError("Não foi possível carregar o ano selecionado.");
    } finally {
      if (request === requestRef.current) setLoading(false);
    }
  }

  const { resource, summary, year, months } = data;
  const target = summary.target;
  const compact = useCompactLayout();
  const labelFont = compact ? 8 : 10;
  const yearOptions = data.availableYears.includes(year) ? data.availableYears : [year, ...data.availableYears].sort((a, b) => b - a);

  const subtitle = [resource.code ?? resource.label, resource.code ? resource.description : null, String(year)]
    .filter(Boolean)
    .join(" · ");

  // Topo (px) de cada barra, para o rótulo de DTM desviar do rótulo da barra.
  const barTops = new Map<number, number>();

  return (
    <article className={`panel rounded-lg p-4 ${className}`} aria-busy={loading}>
      <header className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-[11px] font-extrabold uppercase tracking-wide text-gold-deep">
            Evolução anual de manutenção e disponibilidade
          </h3>
          <p className="text-[12px] font-semibold text-ink">{subtitle}</p>
          <p className="text-[11px] text-neutralized-strong">
            Visão anual (jan–dez) com todos os eventos da máquina
            {pageFiltersActive ? " — não segue o período nem os filtros de status da página." : "."}
          </p>
        </div>
        <label className="flex items-center gap-1.5 text-[11px] font-semibold text-neutralized-strong">
          Ano:
          <select
            value={year}
            disabled={loading}
            onChange={(event) => changeYear(Number(event.target.value))}
            className={`rounded-md border border-zinc-300 bg-white px-2 py-1 text-[12px] font-bold text-ink ${FOCUS_RING}`}
            aria-label="Ano do gráfico anual"
          >
            {yearOptions.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </select>
        </label>
      </header>

      <SummaryStrip data={data} />

      {error ? <p className="mb-2 text-[11px] font-semibold text-danger-strong">{error}</p> : null}

      <div className={`h-[300px] w-full transition-opacity ${loading ? "opacity-50" : ""}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={months} margin={{ left: 0, right: compact ? 52 : 56, top: 24, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" stroke={CHART_CHROME.onLight.grid} vertical={false} />
            <XAxis dataKey="label" interval={0} height={34} tickLine={false} tick={<MonthTick months={months} compact={compact} />} />
            {/* Eixo ÚNICO de 0 a 100%: Manutenção, DTM e Meta na mesma escala. */}
            <YAxis
              domain={[0, 100]}
              ticks={[0, 20, 40, 60, 80, 100]}
              tick={{ fontSize: 11, fill: CHART_CHROME.onLight.axis }}
              tickFormatter={(value: number) => `${value}%`}
              width={42}
            />
            <Tooltip content={<AnnualTooltip months={months} resourceLabel={resource.label} target={target} />} />
            <ReferenceLine
              y={target}
              stroke={GOLD.DEFAULT}
              strokeWidth={2}
              strokeDasharray="6 4"
              ifOverflow="extendDomain"
              label={{ value: `Meta ${formatNumber(target, 0)}%`, position: "right", fill: GOLD.deep, fontSize: compact ? 9 : 10, fontWeight: 700 }}
            />
            <Bar dataKey="maintenancePercent" name="Manutenção (%)" fill={PC_FACTORY_COLORS.MANUTENCAO} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
              <LabelList dataKey="maintenancePercent" content={<MaintenanceLabel barTops={barTops} fontSize={labelFont} />} />
            </Bar>
            <Line
              type="linear"
              dataKey="dtmPercent"
              name="DTM (%)"
              stroke={PC_FACTORY_COLORS.PRODUCAO}
              strokeWidth={2}
              connectNulls={false}
              dot={<DtmDot months={months} />}
              activeDot={false}
              isAnimationActive={false}
            >
              <LabelList dataKey="dtmPercent" content={<DtmLabel months={months} barTops={barTops} fontSize={labelFont} stagger={compact} />} />
            </Line>
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <Legend target={target} />
    </article>
  );
}

/* ------------------------------------------------------------------ */
/* Faixa de indicadores                                               */
/* ------------------------------------------------------------------ */

function SummaryStrip({ data }: { data: PcFactoryAnnualEvolution }) {
  const { summary } = data;
  const hasData = summary.validMonths > 0;
  const dtmTone = !hasData ? "text-neutralized-strong" : isOnTarget(summary) ? "text-success-strong" : "text-danger-strong";
  const deviationTone =
    summary.deviationPp === null || summary.deviationPp === 0
      ? "text-neutralized-strong"
      : summary.deviationPp > 0
        ? "text-success-strong"
        : "text-danger-strong";

  return (
    <dl className="mb-3 grid grid-cols-2 gap-px overflow-hidden rounded-md border border-zinc-200 bg-zinc-200 sm:grid-cols-4">
      <SummaryItem
        label={summary.isComplete ? "DTM média anual" : "DTM acumulada no ano"}
        value={formatPercent(summary.dtmPercent)}
        tone={dtmTone}
        hint={summary.isComplete ? "12 de 12 meses com dados válidos" : `${summary.validMonths} de 12 meses com dados válidos`}
      />
      <SummaryItem label="Meta" value={formatPercent(summary.target)} tone="text-gold-deep" hint="DTM gerencial" />
      <SummaryItem label="Desvio da meta" value={formatPp(summary.deviationPp)} tone={deviationTone} hint={summary.targetStatus ? TARGET_TEXT[summary.targetStatus] : "Sem base de cálculo"} />
      <SummaryItem
        label="Meses na meta"
        value={hasData ? `${summary.monthsOnTarget} de ${summary.validMonths}` : "—"}
        tone="text-ink"
        hint={hasData ? `${summary.monthsBelowTarget} abaixo · Manutenção ${formatPercent(summary.maintenancePercent)}` : "Nenhum mês válido"}
      />
    </dl>
  );
}

function SummaryItem({ label, value, tone, hint }: { label: string; value: string; tone: string; hint: string }) {
  return (
    <div className="bg-white/80 px-3 py-2">
      <dt className="text-[10px] font-extrabold uppercase tracking-wide text-neutralized-strong">{label}</dt>
      <dd className={`text-[17px] font-extrabold leading-tight tabular-nums ${tone}`}>{value}</dd>
      <dd className="truncate text-[10px] text-neutralized-strong" title={hint}>
        {hint}
      </dd>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Marcas e rótulos                                                   */
/* ------------------------------------------------------------------ */

type LabelProps = {
  x?: number | string;
  y?: number | string;
  width?: number | string;
  value?: number | string | null;
  index?: number;
};

function numeric(value: LabelProps["value"]): number | null {
  if (value === null || value === undefined || value === "") return null;
  const parsed = typeof value === "number" ? value : Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** "1,2%" acima da barra vermelha. */
function MaintenanceLabel({ barTops, fontSize, x, y, width, value, index }: LabelProps & { barTops: Map<number, number>; fontSize: number }) {
  const percent = numeric(value);
  const left = Number(x);
  const top = Number(y);
  const barWidth = Number(width);
  if (percent === null || index === undefined || ![left, top, barWidth].every(Number.isFinite)) return null;
  barTops.set(index, top);
  return (
    <text x={left + barWidth / 2} y={top - 4} textAnchor="middle" fontSize={fontSize} fontWeight={700} fill={SEMANTIC.danger.on_light}>
      {formatPercent(percent, 1)}
    </text>
  );
}

/** Distância mínima (px) entre os dois rótulos do mesmo mês antes de desviar. */
const LABEL_COLLISION_PX = 14;

/**
 * "98,8%" junto ao ponto, verde na meta e vermelho abaixo dela. Em tela estreita os
 * meses alternam acima/abaixo do ponto para os rótulos vizinhos não se encostarem.
 */
function DtmLabel({
  months,
  barTops,
  fontSize,
  stagger,
  x,
  y,
  value,
  index
}: LabelProps & { months: AnnualMonthPoint[]; barTops: Map<number, number>; fontSize: number; stagger: boolean }) {
  const percent = numeric(value);
  const cx = Number(x);
  const cy = Number(y);
  if (percent === null || index === undefined || ![cx, cy].every(Number.isFinite)) return null;

  const above = cy - 9;
  const below = cy + fontSize + 8;
  let labelY = stagger && index % 2 === 1 ? below : above;
  const barTop = barTops.get(index);
  if (barTop !== undefined && Math.abs(labelY - (barTop - 4)) < LABEL_COLLISION_PX) labelY = labelY === above ? below : above;

  const point = months[index];
  return (
    <text
      x={cx}
      y={labelY}
      textAnchor="middle"
      fontSize={fontSize}
      fontWeight={700}
      fill={point && isOnTarget(point) ? SEMANTIC.success.on_light : SEMANTIC.danger.on_light}
      stroke="#ffffff"
      strokeWidth={3}
      paintOrder="stroke"
    >
      {formatPercent(percent, 1)}
    </text>
  );
}

/** Ponto da DTM: verde na meta, vermelho abaixo; anel branco para destacar da linha. */
function DtmDot({ months, cx, cy, index }: { months: AnnualMonthPoint[]; cx?: number; cy?: number; index?: number }) {
  const point = index === undefined ? undefined : months[index];
  if (!point || point.dtmPercent === null || cx === undefined || cy === undefined || !Number.isFinite(cx) || !Number.isFinite(cy)) {
    return <g />;
  }
  return (
    <circle
      cx={cx}
      cy={cy}
      r={4.5}
      fill={isOnTarget(point) ? SEMANTIC.success.DEFAULT : SEMANTIC.danger.on_light}
      stroke="#ffffff"
      strokeWidth={2}
    />
  );
}

/** Mês no eixo; meses sem base levam "s/d" abaixo, em tom apagado. */
function MonthTick({ months, compact, x, y, payload, index }: { months: AnnualMonthPoint[]; compact: boolean; x?: number; y?: number; payload?: { value: string }; index?: number }) {
  if (x === undefined || y === undefined || !payload) return <g />;
  const point = index === undefined ? undefined : months[index];
  const valid = point?.status === "VALIDO";
  return (
    <g transform={`translate(${x},${y})`}>
      <text dy={12} textAnchor="middle" fontSize={compact ? 10 : 11} fill={valid ? CHART_CHROME.onLight.axis : SEMANTIC.neutral.DEFAULT}>
        {payload.value}
      </text>
      {!valid ? (
        <text dy={24} textAnchor="middle" fontSize={9} fill={SEMANTIC.neutral.DEFAULT}>
          s/d
        </text>
      ) : null}
    </g>
  );
}

function Legend({ target }: { target: number }) {
  return (
    <ul className="mt-2 flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[11px] font-semibold text-neutralized-strong">
      <li className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-3 rounded-sm" style={{ background: PC_FACTORY_COLORS.MANUTENCAO }} aria-hidden />
        Manutenção (%)
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="18" height="10" aria-hidden>
          <line x1="0" y1="5" x2="18" y2="5" stroke={PC_FACTORY_COLORS.PRODUCAO} strokeWidth="2" />
          <circle cx="9" cy="5" r="3.5" fill={SEMANTIC.success.DEFAULT} stroke="#fff" strokeWidth="1.5" />
        </svg>
        DTM (%)
      </li>
      <li className="flex items-center gap-1.5">
        <svg width="20" height="10" aria-hidden>
          <line x1="0" y1="5" x2="20" y2="5" stroke={GOLD.DEFAULT} strokeWidth="2" strokeDasharray="5 3" />
        </svg>
        Meta {formatNumber(target, 0)}%
      </li>
      <li className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: SEMANTIC.danger.on_light }} aria-hidden />
        Mês abaixo da meta
      </li>
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Tooltip                                                            */
/* ------------------------------------------------------------------ */

function AnnualTooltip({
  active,
  label,
  months,
  resourceLabel,
  target
}: TooltipProps<number, string> & { months: AnnualMonthPoint[]; resourceLabel: string; target: number }) {
  if (!active) return null;
  // Lido pelo rótulo do mês, não pelo payload: num mês sem dados o payload vem vazio.
  const point = months.find((month) => month.label === label);
  if (!point) return null;
  const [year] = point.period.split("-");

  return (
    <div className="max-w-[260px] rounded-md border border-zinc-300 bg-white px-3 py-2 text-[11px] font-medium leading-relaxed text-ink shadow-lg">
      <p className="font-bold text-gold-deep">{resourceLabel}</p>
      <p className="mb-1 font-bold">
        {ANNUAL_MONTH_NAMES[point.month - 1]}/{year}
      </p>
      {point.status !== "VALIDO" ? (
        <p className="text-neutralized-strong">{STATUS_TEXT[point.status]}</p>
      ) : (
        <>
          <Row label="Tempo Operacional (TO)" value={formatHours(point.toHours)} />
          <Row label="Tempo de Manutenção (TM)" value={formatHours(point.tmHours)} />
          <Row label="Aguardando Manutenção (Ag)" value={formatHours(point.agHours)} />
          <Row label="Manutenção" value={formatPercent(point.maintenancePercent)} tone="text-danger-strong" />
          <Row label="DTM" value={formatPercent(point.dtmPercent)} tone={isOnTarget(point) ? "text-success-strong" : "text-danger-strong"} />
          <Row label="Meta" value={formatPercent(target)} tone="text-gold-deep" />
          <Row
            label="Desvio"
            value={formatPp(point.deviationPp)}
            tone={isOnTarget(point) ? "text-success-strong" : "text-danger-strong"}
          />
          {point.targetStatus ? <p className="font-bold">{resultText(point.targetStatus, point.deviationPp)}</p> : null}
          <Row label="Quebras (corretivas)" value={String(point.repairEvents)} />
          <Row label="Eventos aguardando" value={String(point.waitingEvents)} />
        </>
      )}
      {point.openRecords > 0 ? (
        <p className="mt-1 text-[10px] text-neutralized-strong">
          {point.openRecords} registro(s) sem término fora das somas de horas.
        </p>
      ) : null}
    </div>
  );
}

function resultText(status: TargetStatus, deviationPp: number | null): string {
  if (status === "NA_META" || deviationPp === null) return "Resultado: na meta";
  const amount = `${formatNumber(Math.abs(deviationPp), 2)} p.p.`;
  return status === "ACIMA" ? `Resultado: ${amount} acima da meta` : `Resultado: ${amount} abaixo da meta`;
}

function Row({ label, value, tone = "" }: { label: string; value: string; tone?: string }) {
  return (
    <p className="flex justify-between gap-3">
      <span className="text-neutralized-strong">{label}:</span>
      <strong className={`font-bold tabular-nums ${tone}`}>{value}</strong>
    </p>
  );
}

/** Tela estreita (≤ 640 px): rótulos menores e alternados. */
function useCompactLayout(): boolean {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 640px)");
    const update = () => setCompact(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return compact;
}
