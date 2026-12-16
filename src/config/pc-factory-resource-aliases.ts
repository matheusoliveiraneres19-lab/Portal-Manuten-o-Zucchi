/**
 * IDENTIDADE DOS RECURSOS DO PC-FACTORY — aliases VALIDADOS.
 *
 * O PROBLEMA
 * A partir da exportação de out/2026, o G0015 passou a trazer na coluna "Apelido
 * Recurso" o CÓDIGO do recurso ("MF01-G07") no lugar da DESCRIÇÃO usada até set/2026
 * ("Multifio 01 - Gasp"). Como `resourceCode` nunca veio preenchido (100% nulo nos
 * 103.044 registros auditados em 2026-12-16), a mesma máquina ficou gravada sob dois
 * `resourceName` e o filtro por máquina enxergava só um lado do histórico — a MF01-G07
 * mostrava apenas outubro e novembro.
 *
 * A REGRA
 * Uma máquina só é unificada quando há associação COMPROVADA, registrada aqui:
 *
 *  - o código do PC-Factory corresponde 1:1 a um equipamento raiz do cadastro SAP de
 *    locais de instalação (mesma família, número e galpão: MF01-G07 → ZC-SR-G07-MF-0001);
 *  - a descrição desse equipamento no SAP é a do nome antigo ("MULTIFIO 01 GASPARI");
 *  - a série antiga termina exatamente onde a nova começa (01/10/2026), sem sobreposição;
 *  - não existe outro candidato para o mesmo código.
 *
 * O que NÃO se faz, de propósito: semelhança textual, distância de edição, "contém",
 * prefixo ou número parecido. Um nome que não está nesta lista continua sendo uma
 * máquina própria. Casamento só por `trim`, espaços repetidos e caixa.
 *
 * Validado com a gestão em 2026-12-16 (MF01-G07 conferida contra o arquivo G0015 de
 * jan–ago: 1.278 eventos, mesma contagem mês a mês do banco).
 */

export type PcFactoryResourceIdentity = {
  /** Código do recurso no PC-Factory — identificador principal e valor do filtro. */
  code: string;
  /** Descrição usada nas exportações até set/2026. Rótulo complementar. */
  description: string;
  /** Outros `resourceName` gravados para a MESMA máquina (além do código). */
  aliases: readonly string[];
  /** Equipamento raiz correspondente no cadastro SAP — a evidência da associação. */
  sapTag: string;
};

export const PC_FACTORY_RESOURCE_IDENTITIES: readonly PcFactoryResourceIdentity[] = [
  { code: "MF01-G07", description: "Multifio 01 - Gasp", aliases: ["Multifio 01 - Gasp"], sapTag: "ZC-SR-G07-MF-0001" },
  { code: "MF02-G07", description: "Multifio 02 - Gasp", aliases: ["Multfio 02 - Gasp"], sapTag: "ZC-SR-G07-MF-0002" },
  { code: "MF03-G07", description: "Multifio 03 - BM", aliases: ["Multifio 03 - BM"], sapTag: "ZC-SR-G07-MF-0003" },
  { code: "MF04-G07", description: "Multifio 04 - BM", aliases: ["Multifio 04 - BM"], sapTag: "ZC-SR-G07-MF-0004" },
  { code: "MF05-G07", description: "Multifio 05 - Skystone", aliases: ["Multfio 05 -Skystone"], sapTag: "ZC-SR-G07-MF-0005" },
  { code: "MF06-G07", description: "Multifio 06 - Skystone", aliases: ["Multfio 06 -Skystone"], sapTag: "ZC-SR-G07-MF-0006" },
  { code: "MF07-G07", description: "Multifio 07 - Skystone", aliases: ["Multfio 07 -Skystone"], sapTag: "ZC-SR-G07-MF-0007" },
  { code: "MF08-G07", description: "Multifio 08 - Skystone", aliases: ["Multfio 08 -Skystone"], sapTag: "ZC-SR-G07-MF-0008" },
  { code: "NF01-G07", description: "Nanofio 01 - G07", aliases: ["Nanofio 01 - G07"], sapTag: "ZC-SR-G07-NF-0001" },
  { code: "TC01-G07", description: "Tear Convencional 01", aliases: ["Tear Convencional 01"], sapTag: "ZC-SR-G07-TC-0001" },
  { code: "TC02-G07", description: "Tear Convencional 02", aliases: ["Tear Convencional 02"], sapTag: "ZC-SR-G07-TC-0002" },
  { code: "TC03-G07", description: "Tear Convencional 03", aliases: ["Tear Convencional 03"], sapTag: "ZC-SR-G07-TC-0003" },
  { code: "TC04-G07", description: "Tear Convencional 04", aliases: ["Tear Convencional 04"], sapTag: "ZC-SR-G07-TC-0004" },
  { code: "TC05-G07", description: "Tear Convencional 05", aliases: ["Tear Convencional 05"], sapTag: "ZC-SR-G07-TC-0005" },
  { code: "TD01-G07", description: "Tear Diamantado 01", aliases: ["Tear Diamantado 01"], sapTag: "ZC-SR-G07-TD-0001" },
  { code: "TD02-G07", description: "Tear Diamantado 02", aliases: ["Tear Diamantado 02"], sapTag: "ZC-SR-G07-TD-0002" },
  { code: "TD03-G07", description: "Tear Diamantado 03", aliases: ["Tear Diamantado 03"], sapTag: "ZC-SR-G07-TD-0003" },
  { code: "EV01-G07", description: "Envelopamento - G07", aliases: ["Envelopamento - G07"], sapTag: "ZC-SR-G07-EV-0001" }
];

/**
 * Pares NÃO ativados — aguardam validação da gestão. Ficam aqui só como registro da
 * auditoria; nada no portal lê esta lista. Motivo de cada um:
 *
 *  - BF01..BF04-PTB ↔ Bifio 01..04: o galpão do código (PTB) não bate com o SAP (GBF).
 *  - FS01-G03, FS02-G03, FS03-G07 ↔ Forno Secagem 01 / 02 G03 / 03 G03 / 03 G07: a
 *    numeração antiga não corresponde à nova nem ao SAP.
 *  - TQ01-G04, TQ02-G07, TQ03-G07 ↔ Tanque de Imersão 01..03: no SAP o TQ-0001 é o
 *    "TANQUE 02" e o TQ-0002 é o "TANQUE 01" — numeração cruzada.
 *  - PZ01-G03, PZ02-G04, PZ03-G04 ↔ Politriz 19 - Breton / 22 - Simec: há dois
 *    candidatos Simec 22S (G3 e G4) para um único nome antigo.
 *  - LV03-G04 ↔ Levigadora 20 Keda: só o fabricante/modelo liga os dois.
 */
export const PC_FACTORY_PENDING_RESOURCE_IDENTITIES = [
  "BF01-PTB",
  "BF02-PTB",
  "BF03-PTB",
  "BF04-PTB",
  "FS01-G03",
  "FS02-G03",
  "FS03-G07",
  "TQ01-G04",
  "TQ02-G07",
  "TQ03-G07",
  "PZ01-G03",
  "PZ02-G04",
  "PZ03-G04",
  "LV03-G04"
] as const;
