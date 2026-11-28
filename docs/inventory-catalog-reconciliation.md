# Reconciliação dos catálogos de inventário

**Data:** 28/11/2026  
**Regras-alvo:** D&D 5e 2014.  
**Banco:** nenhuma alteração no Supabase; nenhum inventário de personagem foi migrado.

## Backup prévio

Antes das alterações, foi copiada a versão original dos dois JSONs, três módulos de catálogo/inventário, o teste de inventário e os três relatórios afetados para:

`C:\Users\Pichau\AppData\Local\Temp\sheet_dnd_inventory_reconcile_2026-11-27_23-57-59`

Foram copiados 9 arquivos. A verificação SHA-256 encontrou zero divergências e confirmou os JSONs e o teste no destino. `D:\Dev\backups` recusou a criação; por isso foi usado o diretório temporário local, fora do projeto. O registro `backup-record.txt` foi guardado junto da cópia.

## Equipamentos

Estado verificado no JSON: 257 registros, IDs únicos e 10 categorias.

| Categoria | Registros |
|---|---:|
| Weapons | 40 |
| Armor | 13 |
| Shields | 1 |
| Adventuring Gear | 86 |
| Ammunition | 4 |
| Clothing | 6 |
| Consumables | 7 |
| Containers | 17 |
| Mounts and Vehicles | 40 |
| Tools | 43 |

Os 40 registros de arma têm estatísticas estruturadas; armaduras e escudo também têm stats. Três pares são aliases do mesmo modelo de besta: Hand/Crossbow, Light Crossbow e Heavy Crossbow. Em cada par, categoria, dano, tipo de dano, alcance, propriedades, peso e preço conferem. A lista visível mantém o registro com `sourceId` correspondente ao `rules.index`, totalizando 37 opções canônicas. Os três IDs alternativos continuam no JSON e continuam resolvíveis; itens existentes não são regravados.

Há 237 registros com `sourceId` que corresponde a `rules.index` e 20 sem `sourceId`. A origem agregada do arquivo declara o conjunto auxiliar 2014, mas os 20 registros sem vínculo não têm evidência individual suficiente para confirmar se são importações ou registros legados. Relatórios anteriores os chamavam de legados; esta reconciliação os classifica como proveniência individual indeterminada.

23 pesos continuam `null`: Sling, sete pacotes, nove montarias/animais e seis veículos. O valor `null` significa desconhecido/não estruturado, não zero. Nenhum peso foi inventado ou convertido para zero. Valores numéricos existentes permanecem não negativos; descrição, preço, regras e stats não foram reescritos.

## Itens mágicos

O JSON contém 376 IDs únicos válidos e mantém `isCompleteSrdCatalog: false`. A interface lista 375 opções porque não exibe duas vezes Potion of Healing.

O campo `sourceRecord` oferece uma contagem reproduzível: 362 registros têm `sourceRecord` e `sourceId === sourceRecord.index`; 14 registros não têm `sourceRecord`. A raiz declara a origem auxiliar como 5e-bits/5e-database, commit `a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f`, conjunto 2014. Os 362 vínculos são atribuíveis ao conjunto 2014 declarado. Para os outros 14, a fonte legada é indeterminada individualmente, ainda que seus campos `source` e `referenceUrl` façam alegações de origem. Não se usa prefixo do ID como prova: existem 281 IDs `srd-*` e 95 sem esse prefixo, uma divisão diferente de `sourceRecord`.

Contagens adicionais verificadas: 362 pesos desconhecidos, 281 referências nulas, 7 registros com cargas e 13 registros que requerem item-base.

### Potion of Healing

| ID preservado | Categoria/raridade | Sintonização | Peso | Propriedades estruturadas |
|---|---|---|---:|---|
| `potion-of-healing` | potion/common | não | 0,5 lb | healing `2d4+2`, consumable |
| `srd-potion-of-healing-common` | potion/common | não | desconhecido | sem propriedades estruturadas |

Os registros têm mesma identidade e efeito comum segundo os dados/descrição de origem incorporados: recuperar `2d4 + 2` PV. A diferença é de completude dos metadados, não de mecânica declarada: o primeiro tem peso e propriedades estruturadas; o segundo mantém seu `sourceRecord` direto, mas não estrutura esses campos. `potion-of-healing` foi escolhido como canônico de exibição por ter os metadados mais ricos. Ambos os IDs continuam retornados por `getMagicItemById`; `getMagicItemForDisplay` resolve o segundo ao canônico apenas para apresentação. Nenhuma instância em `sheet.inventory` é migrada ou removida.

## Manifesto e testes

`src/data/inventory_catalog_manifest_5e_2014.json` registra contagens, categorias, campos de proveniência, pesos desconhecidos e aliases revisados. `tests/inventory.test.mjs` deriva suas expectativas desse manifesto e também verifica IDs únicos, correspondência de origem, stats e filtros.

As quatro assertions antigas foram atualizadas:

1. Fontes/pesos agora conferem `sourceId`, lista explícita de 23 pesos desconhecidos e valores numéricos válidos, em vez de supor peso ausente somente para Sling.
2. A cobertura distingue 40 registros de arma com stats de 37 opções canônicas na interface; mantém 13 armaduras e 1 escudo.
3. O teste valida os 376 IDs mágicos e os 375 itens exibidos, mantendo os 14 registros sem proveniência identificada e `isCompleteSrdCatalog: false`.
4. A busca por `cloak` espera os seis resultados atuais, sem limitar artificialmente a pesquisa.

`Potion of Healing` também tem teste de alias legado, apresentação canônica e ausência de duplicata nas opções. Os filtros de categoria, raridade e sintonização seguem testados.

## Arquivos modificados

- `src/data/inventory_catalog_manifest_5e_2014.json` — novo manifesto de cobertura.
- `src/lib/inventoryCatalogManifest.ts` — aliases e IDs canônicos compartilhados.
- `src/lib/inventory.ts` — opções de equipamento deduplicadas sem excluir IDs internos.
- `src/lib/magicItemCatalog.ts` — pesquisa/listagem canônica e resolução de ID legado para apresentação.
- `src/components/InventorySection.tsx` — opções-base sem aliases repetidos e metadados legados enriquecidos apenas na apresentação.
- `tests/inventory.test.mjs` — expectativas verificáveis pelo manifesto.
- `docs/catalog-coverage-report.md`, `docs/pre-release-catalog-audit.md`, `docs/pre-release-issues.md`, `docs/pre-release-summary.md` e `docs/pre-release-functional-audit.md` — status e contagens reconciliados, preservando as fotografias históricas.

## Pendências

- Confirmar a proveniência individual dos 20 equipamentos sem `sourceId` e dos 14 itens mágicos sem `sourceRecord`.
- O catálogo mágico continua parcial; os dados existentes não comprovam cobertura integral do SRD.
- Efeitos de itens mágicos continuam parcialmente estruturados e não são automatizados em geral.
- Os 23 pesos de equipamento desconhecidos permanecem sem alteração até haver fonte verificável.
