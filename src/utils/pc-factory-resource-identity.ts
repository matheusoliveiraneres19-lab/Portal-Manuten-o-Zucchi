/**
 * RESOLUÇÃO DE IDENTIDADE DE MÁQUINA do PC-Factory — função central.
 *
 * Responde "estes dois `resourceName` são a mesma máquina?" usando SÓ o cadastro de
 * aliases validados (src/config/pc-factory-resource-aliases.ts). Nome fora do cadastro
 * é uma identidade própria — nunca há aproximação por semelhança.
 *
 * Puro: sem Prisma, sem React.
 */
import {
  PC_FACTORY_RESOURCE_IDENTITIES,
  type PcFactoryResourceIdentity
} from "@/config/pc-factory-resource-aliases";

/**
 * Chave de comparação: só `trim`, espaços repetidos e caixa. "  MF01-g07 " e "MF01-G07"
 * são o mesmo nome; "Multifio 1 - Gasp" NÃO é "Multifio 01 - Gasp".
 */
export function normalizeResourceKey(value: string): string {
  return value.replace(/\s+/g, " ").trim().toLowerCase();
}

/** Índice chave normalizada → identidade, montado uma vez a partir do cadastro. */
function buildIndex(identities: readonly PcFactoryResourceIdentity[]): Map<string, PcFactoryResourceIdentity> {
  const index = new Map<string, PcFactoryResourceIdentity>();
  for (const identity of identities) {
    for (const name of [identity.code, ...identity.aliases]) {
      const key = normalizeResourceKey(name);
      const existing = index.get(key);
      // Um nome em duas identidades seria unificar máquinas diferentes: falha alto.
      if (existing && existing !== identity) {
        throw new Error(`Alias "${name}" atribuído a ${existing.code} e ${identity.code}.`);
      }
      index.set(key, identity);
    }
  }
  return index;
}

const IDENTITY_INDEX = buildIndex(PC_FACTORY_RESOURCE_IDENTITIES);

/** Máquina resolvida: o identificador principal e TODOS os nomes gravados dela. */
export type ResolvedPcFactoryResource = {
  /** Código quando validado; senão o próprio nome informado (aparado). */
  key: string;
  code: string | null;
  description: string | null;
  /** "MF01-G07 · Multifio 01 - Gasp", ou o nome cru quando não há cadastro. */
  label: string;
  /** Nomes a consultar no banco, sem repetição. */
  names: string[];
};

export function resolvePcFactoryResource(
  name: string,
  identities: readonly PcFactoryResourceIdentity[] = PC_FACTORY_RESOURCE_IDENTITIES
): ResolvedPcFactoryResource {
  const trimmed = name.replace(/\s+/g, " ").trim();
  const index = identities === PC_FACTORY_RESOURCE_IDENTITIES ? IDENTITY_INDEX : buildIndex(identities);
  const identity = index.get(normalizeResourceKey(trimmed));

  if (!identity) {
    return { key: trimmed, code: null, description: null, label: trimmed, names: [trimmed] };
  }

  const names = uniqueNames([identity.code, ...identity.aliases, trimmed]);
  return {
    key: identity.code,
    code: identity.code,
    description: identity.description,
    label: `${identity.code} · ${identity.description}`,
    names
  };
}

/**
 * Seleção do filtro → todos os `resourceName` equivalentes. Escolher "MF01-G07" passa a
 * trazer também os registros gravados como "Multifio 01 - Gasp" (e vice-versa).
 */
export function expandPcFactoryResourceNames(selected: readonly string[]): string[] {
  return uniqueNames(selected.flatMap((name) => resolvePcFactoryResource(name).names));
}

/** Dos nomes existentes no banco, os que pertencem à identidade (tolera espaço/caixa). */
export function matchStoredResourceNames(resolved: ResolvedPcFactoryResource, storedNames: readonly string[]): string[] {
  const keys = new Set(resolved.names.map(normalizeResourceKey));
  return uniqueNames(storedNames.filter((stored) => keys.has(normalizeResourceKey(stored))));
}

function uniqueNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const name of names) {
    if (!name || seen.has(name)) continue;
    seen.add(name);
    out.push(name);
  }
  return out;
}
