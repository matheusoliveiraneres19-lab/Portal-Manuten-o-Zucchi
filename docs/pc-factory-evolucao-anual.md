# PC-Factory — Evolução anual por máquina (DTM G0134 + Manutenção %)

## O que o gráfico mostra

Com **uma** máquina no filtro "Máquina / recurso", o gráfico "Evolução de manutenção e
disponibilidade" vira a visão anual dela: janeiro a dezembro do ano escolhido no seletor
"Ano" do próprio gráfico. Com nenhuma ou várias máquinas, a série mensal do recorte segue
como antes (Disponibilidade Física).

| Marca | Indicador | Fórmula |
|---|---|---|
| Barras vermelhas | Manutenção (%) | TM / TO × 100 |
| Linha verde | DTM (%) | (TO − TM − Ag) / TO × 100 |
| Linha dourada tracejada | Meta | `PC_FACTORY_DTM_TARGET` (90%) |

- **TO**: Tempo Operacional = Carga − Setup (`G0134.LOADTIME`).
- **TM**: Mecânica + Elétrica + Automação + Planejada + Terceiros.
- **Ag**: Aguardando Manutenção, sempre separado de TM. Por isso Manutenção (%) não é 100 − DTM.

As horas de cada mês saem de `buildMachineAvailabilityMetrics`, e a DTM de
`calculateMachineG0134Availability`. É o mesmo motor da tabela de confiabilidade, e
nenhuma fórmula foi duplicada no React. O "H0134" pedido corresponde a este motor
G0134, confirmado com a gestão em 2026-12-16.

Os três indicadores compartilham **um único eixo de 0 a 100%**.

## Acumulado do ano

A DTM do ano é **ponderada pelo TO**: soma TO, TM e Ag dos meses válidos e aplica a
fórmula uma vez. Nunca usa a média simples dos percentuais. O teste
`npm run test:pc-factory-annual` trava o exemplo jan (600 h, 90%) + fev (100 h, 50%) = **84,29%**.

O rótulo "DTM MÉDIA ANUAL" só aparece com o ano encerrado e os 12 meses válidos.
Fora disso, o rótulo é "DTM ACUMULADA NO ANO", com "N de 12 meses com dados válidos".

## Meses sem base

| Situação | Quando | Resultado |
|---|---|---|
| Válido (A/B) | TO > 0 | Manutenção e DTM calculadas (Ag descontado) |
| Sem dados (C) | nenhum registro | sem barra, sem ponto, "s/d" no eixo |
| Sem base (D) | registros, TO = 0 | idem |
| Sem eventos encerrados (E) | só registros sem término | idem |
| Futuro | mês ainda não iniciado | idem |

Nenhum desses casos vira 0% ou 100%, nem entra em "meses abaixo da meta". A linha não
liga meses através de lacunas (`connectNulls={false}`).

## Filtros

O gráfico anual **ignora** o filtro de período e os filtros de status, classificação e
"Só ...". A DTM precisa de todos os eventos da máquina para compor o TO. O período só
escolhe o ano padrão. Os filtros gerais continuam valendo para o restante da página, e o
seletor de ano não altera a URL.

## Identidade das máquinas (causa dos meses faltantes)

A partir da exportação de out/2026, o G0015 passou a trazer o **código** ("MF01-G07") em
"Apelido Recurso", no lugar da **descrição** ("Multifio 01 - Gasp"). `resourceCode` está
100% nulo na base, então a mesma máquina ficou gravada sob dois `resourceName`. O filtro
exato (`resourceName in [...]`) mostrava só out–nov.

A correção é o cadastro central `src/config/pc-factory-resource-aliases.ts`, resolvido
por `src/utils/pc-factory-resource-identity.ts`, que casa apenas por `trim`, espaços e
caixa, sem semelhança textual. Selecionar o código ou o nome antigo traz os dois, e a lista
do filtro mostra uma opção por máquina ("MF01-G07 · Multifio 01 - Gasp"). Os pares
pendentes de validação estão listados no mesmo arquivo e **não** estão ativos.

Nenhum dado foi alterado e não é preciso reimportar.

Conferência no banco (somente leitura): `npm run validate:pc-factory-annual`.
