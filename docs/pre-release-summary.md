# Sheet D&D — resumo executivo pré-lançamento

## Atualização — 28/11/2026

A reconciliação de catálogos corrigiu a incompatibilidade das assertions de inventário e deduplicou aliases apenas na apresentação. A suíte atual passou **53/53 testes**; `npm run build` passou e `npm run lint` terminou sem erros, com três avisos existentes. As informações de 27/11/2026 abaixo foram mantidas como fotografia histórica da auditoria, não como estado atual dos testes/catálogos. Persistem as limitações de proveniência de 20 itens de equipamento e 14 itens mágicos sem vínculo individual de origem; o catálogo mágico continua parcial.

**Auditoria:** 27/11/2026. Análise somente; nenhum código-fonte, JSON, banco, permissão ou configuração de aplicação foi alterado. Foram escritos cinco documentos em `docs/`. O build local atualizou o diretório regenerável/ignorado `dist/`, conforme esperado pelo comando de build.

## ESTADO DO SHEET D&D

Inventário agrupado em **24 áreas funcionais**, conforme a [auditoria funcional](./pre-release-functional-audit.md):

- **18 áreas com implementação encontrada:** 8 têm evidência de teste automatizado dos helpers/regras; 10 foram observadas no código, sem confirmação de ponta a ponta.
- **5 áreas parciais:** PV/Dados de Vida; CA para fontes especiais; skills/resistências; cobertura mecânica de características/descansos; catálogo e efeitos de inventário.
- **1 área com divergência/defeito de validação:** itens mágicos/inventário, com suíte incompatível com os catálogos atuais e duplicidade de nome no catálogo mágico.
- **6 problemas confirmados:** cálculo de CA sem regras de classe/raça; `npm test` falha em quatro assertions de catálogo; nome duplicado de item mágico; README descreve API removida; contagem do relatório de catálogo não corresponde facilmente aos IDs/contagem atuais; build produz bundle de 2,37 MB e warning de chunk acima de 500 kB.
- **5 riscos técnicos principais:** RLS/RPC não verificados; conflito de salvamentos em duas sessões; escopo de redistribuição das descrições Wikidot depende do modo de publicação; ausência de testes E2E e checagem manual; impacto do bundle em redes/dispositivos reais ainda não medido.
- **Pendências de teste manual:** **103** itens no checklist. Nenhum foi marcado concluído.

As categorias são mutuamente exclusivas no inventário de 24 áreas (18 + 5 + 1). “Verificada” se limita aos testes de regra/helper; não significa verificação da aplicação em produção.

## BLOQUEADORES

**P0:** nenhum defeito P0 foi confirmado com as evidências locais.

**P1 / gates antes de publicação:**

1. CA não considera Unarmored Defense ou fórmulas de classe/raça que alteram CA.
2. `npm test` retorna exit 1: 45/49 passaram, quatro assertions de inventário falharam.
3. Não foi possível verificar policies RLS, grants, SQL ou RPCs do Supabase; essa é uma lacuna essencial, não prova de falha remota.
4. Confirmar se a autorização de uso privado/noncommercial relatada cobre o build e a distribuição pretendidos das 373 descrições Wikidot, especialmente se o site ficará publicamente acessível.

Detalhes, evidências, repro e esforço estimado em [pre-release-issues.md](./pre-release-issues.md).

## O QUE FALTA IMPLEMENTAR OU VALIDAR

- Ampliar ou explicitar a cobertura de salvaguardas, perícias e proficiências; hoje Percepção é a única perícia com cálculo visível.
- Definir regras de CA por classe/raça para as fontes que o projeto quer automatizar, sem aplicar fórmulas incompatíveis simultaneamente.
- Revisar mecanicamente as características; 373 descrições possuem texto, mas todas estão marcadas `review-mechanics`.
- Completar integrações que ainda são só referência/catálogo: backgrounds, feats, características raciais e efeitos gerais de itens mágicos.
- Definir estados de magia conhecida/preparada e fontes de conjuração que não sejam classes/subclasses reconhecidas, caso sejam parte do escopo do produto.
- Corrigir ou confirmar os quatro testes de catálogo e documentar proveniência/manifesto para as contagens atuais de itens mágicos.
- Validar RLS/RPC, persistência real, concorrência e comportamento móvel em staging.
- Atualizar o README para refletir o catálogo local e preservar compatibilidade de IDs legados.

## CATÁLOGOS

- Magias: 319 SRD 5.1 / 2014; campos essenciais presentes; não há busca por API em runtime.
- Classes: 12 e 261 features de classe agregadas; tabelas por classe com 20 níveis.
- Subclasses: 71 (40 PHB, 31 XGE), 373 features e descrições em inglês; todas aguardam revisão mecânica.
- Raças: 13 (9 raças e 4 sub-raças). Backgrounds: 1. Feats: 1; estes dois não têm interface de seleção.
- Equipamentos: 257, com 54 registros de stats de arma/armadura/escudo e 23 pesos ausentes.
- Itens mágicos: 376 no JSON, `isCompleteSrdCatalog: false`, 362 pesos ausentes e dois IDs com o mesmo nome “Potion of Healing”. A declaração anterior de 362+14 requer reconciliação com os 281 IDs `srd-*` e 95 IDs legados atuais.
- Recursos de classe: 55. Referências de regras: 223 entradas agrupadas.
- Nenhuma consulta obrigatória Open5e foi encontrada. Supabase/Auth é o serviço externo de runtime; Wikidot/D&D Beyond aparecem como links externos.

Contagens, campos e lacunas por arquivo em [pre-release-catalog-audit.md](./pre-release-catalog-audit.md).

## PRONTIDÃO PARA PUBLICAÇÃO

### **Auditoria inconclusiva**

O build passa, mas isso não valida autenticação, autorização, persistência remota ou interface. As políticas RLS e as RPCs são essenciais para avaliar privacidade e acesso entre campanhas, e não puderam ser inspecionadas. Além disso, `npm test` não está verde, a CA tem lacuna funcional conhecida e 103 itens aguardam validação manual. Não há base suficiente para declarar pronto para produção.

## DOCUMENTOS GERADOS

1. [Auditoria funcional completa](./pre-release-functional-audit.md)
2. [Problemas e prioridades](./pre-release-issues.md)
3. [Auditoria dos catálogos](./pre-release-catalog-audit.md)
4. [Checklist manual — 103 itens pendentes](./pre-release-manual-checklist.md)
5. Este resumo executivo.

## Validação local executada

- `npm.cmd run build`: passou; aviso de chunk JS minificado 2,366.35 kB (472.67 kB gzip), acima de 500 kB.
- `npm.cmd run lint`: exit 0; três avisos `react(set-state-in-effect)` em `src/App.tsx`.
- `npm.cmd test`: exit 1; 45 passaram e 4 falharam por assertions de catálogo antigo em `tests/inventory.test.mjs`.
- Nenhum teste manual, teste com banco remoto, deploy ou alteração de Supabase foi realizado.
- Não foi possível consultar branch/commit/status: esta pasta de trabalho não contém metadados `.git`.
