import { NextResponse, type NextRequest } from "next/server";
import { getPcFactoryAnnualEvolution } from "@/services/pc-factory.service";
import { requireApiSession } from "@/lib/auth-guard";
import { PC_FACTORY_DEFAULT_MODE, type PcFactoryCalculationMode } from "@/types/pc-factory";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Evolução anual de UMA máquina — usada pelo seletor de ano do gráfico.
 *
 * Recebe só máquina, ano e modo: o seletor troca o ano do GRÁFICO sem mexer nos filtros
 * gerais da página (período, status, classificação), que continuam valendo para o resto.
 */
export async function GET(request: NextRequest) {
  const { error } = await requireApiSession();
  if (error) return error;

  try {
    const search = request.nextUrl.searchParams;
    const machine = search.get("machine")?.trim();
    if (!machine) {
      return NextResponse.json({ error: "Parâmetro 'machine' é obrigatório." }, { status: 400 });
    }

    const rawYear = Number(search.get("year"));
    const year = Number.isInteger(rawYear) && rawYear >= 2000 && rawYear <= 2100 ? rawYear : undefined;
    const rawMode = search.get("mode");
    const mode: PcFactoryCalculationMode =
      rawMode === "INTERVALO_REAL" || rawMode === "G0134_OFICIAL" ? rawMode : PC_FACTORY_DEFAULT_MODE;

    return NextResponse.json(await getPcFactoryAnnualEvolution({ resource: machine, year, mode }));
  } catch (error) {
    console.error("Falha ao carregar a evolução anual PC-Factory.", error);
    return NextResponse.json({ error: "Falha ao carregar a evolução anual." }, { status: 500 });
  }
}
