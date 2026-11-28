# Sheet D&D — Auditoria de cobertura dos catálogos locais

**Regras-alvo:** D&D 5e 2014. O diretório-fonte importado foi exclusivamente `src/2014/en`; nenhum registro de 2024 foi usado.

**Fontes e licenças**

- SRD 5.1 oficial da Wizards of the Coast, licenciado sob CC BY 4.0. Atribuição incluída nos catálogos: “This work includes material taken from the System Reference Document 5.1 (SRD 5.1) by Wizards of the Coast LLC and available at https://dnd.wizards.com/resources/systems-reference-document. The SRD 5.1 is licensed under the Creative Commons Attribution 4.0 International License available at https://creativecommons.org/licenses/by/4.0/legalcode.” [SRD 5.1 oficial](https://media.wizards.com/2023/downloads/dnd/SRD_CC_v5.1.pdf)
- Dados estruturados auxiliares: [5e-bits/5e-database](https://github.com/5e-bits/5e-database), commit `a6212beb4b278917c2cff41c2b04c4ef4f3e0d6f`, diretório `src/2014/en`. O repositório está arquivado; seu README informa OGL 1.0a para o conteúdo. O repositório também contém licença MIT para o código. A licença do código não foi tratada como licença do conteúdo.
- As 71 subclasses PHB/Xanathar, IDs, níveis, escolhas, recursos e resumos anteriores foram preservados. A descrição integral das características foi obtida das páginas Wikidot referenciadas, que exibem licença CC BY-SA 3.0 no rodapé. O usuário informou possuir autorização para uso não comercial na mesa privada; as descrições não devem ser redistribuídas comercialmente. A mecânica continua marcada para revisão.

## Cobertura

| Catálogo | Registros | Cobertura da fonte | Dados ausentes / observações | Dependência da API | Situação |
|---|---:|---|---|---|---|
| Magias | 319 | 319 registros do conjunto SRD 2014; IDs estáveis compatíveis com `open5e:srd-2014:<key>` | Campos estruturais obrigatórios usados pela busca e pelos detalhes presentes em todos os 319. Dados de dano estruturado em 66; salvaguardas e casos mecânicos devem ser revisados antes de automação. | Não | Migrado com pendências |
| Classes | 12 | 12 classes e 240 linhas de progressão (níveis 1–20); 261 características de classe ligadas às progressões | 261 é a união das características referenciadas pelos níveis base, não a contagem total de `Features` do conjunto auxiliar. Descrições presentes nas 261. Escolhas/efeitos não foram verificados mecanicamente um a um. | Não | Migrado com pendências |
| Subclasses | 71 | Catálogo local PHB/XGE; 373 descrições com referência de página | 361 descrições extraídas por correspondência de nome/contexto e 12 campos compostos das listas de magias/progressões já presentes; IDs únicos, níveis válidos, nenhum campo de descrição ausente. Todas seguem marcadas para revisão mecânica; texto presente não comprova correção das regras. Descrições em inglês. | Não | Migrado com pendências |
| Raças/sub-raças | 13 | 9 raças + 4 sub-raças do conjunto SRD; nomes exibidos em pt-BR preservados, inclusive IDs legados | Tamanho e deslocamento das sub-raças são herdados do registro de raça-base e ligados por `baseRaceId`. Escolhas e efeitos raciais não são aplicados automaticamente. | Não | Migrado com pendências |
| Antecedentes | 1 | Acolyte, conjunto SRD 2014 | É a cobertura disponível no conjunto estruturado consultado; opções de idioma/equipamento existem no registro, mas não há tela de antecedentes. | Não | Migrado com pendências |
| Talentos | 1 | Grappler, conjunto SRD 2014 | É a cobertura disponível no conjunto estruturado consultado; nenhum talento é concedido automaticamente. | Não | Migrado com pendências |
| Equipamentos | 257 | 237 registros possuem `sourceId` que corresponde ao `rules.index`; 20 não têm esse vínculo e permanecem com proveniência individual indeterminada. | Categorias: 40 armas brutas (37 opções canônicas após resolver três aliases de besta), 13 armaduras, 1 escudo e demais itens conforme manifesto. 23 pesos são `null` e seguem desconhecidos; 54 registros têm stats estruturados. | Não | Migrado com pendências |
| Itens mágicos | 376 IDs válidos; 375 opções únicas exibidas | 362 registros têm `sourceRecord` e `sourceId` correspondentes no conjunto declarado 2014; 14 registros preservados não têm `sourceRecord` e têm origem individual pendente. | 362 pesos desconhecidos, 281 referências nulas, 7 registros com cargas e 13 que requerem equipamento-base. Uma duplicidade semântica de Potion of Healing mantém os dois IDs, mas exibe a opção canônica uma vez. `isCompleteSrdCatalog` permanece `false`. | Não | Migrado com pendências |
| Referências de regras | 223 | Condições 15, tipos de dano 13, perícias 18, idiomas 16, características raciais 38, proficiências 117 e regras gerais 6 | Conteúdo de referência disponível localmente; nem todas as tabelas têm tela consumidora. | Não | Migrado com pendências |
| Recursos de classe | 55 | Catálogo de recursos anteriormente mantido em TypeScript | Definições migradas sem mudar calculadoras explícitas, identificadores, recuperação ou estado salvo. Revisão mecânica continua necessária para recursos de PHB/XGE. | Não | Migrado com pendências |

## Integração e compatibilidade

- A busca de magias agora filtra o JSON local por classe, círculo e nome, mantém páginas de 20 resultados e preserva os IDs/document key já salvos. Detalhes consultam o catálogo local. Itens antigos fora do SRD não são removidos ao abrir uma ficha.
- Características de classe, níveis de progressão e subclasse vêm de JSON. O acesso ao catálogo das 71 subclasses agora lê as 373 características e descrições incorporadas ao próprio JSON, em vez de uma tabela TypeScript paralela. Os detalhes das habilidades exibem o texto completo e um link para a página de referência.
- Inventário e itens mágicos consomem JSON local. Os IDs e definições anteriores foram retidos; aliases de besta e Potion of Healing são resolvidos apenas para exibição, sem migrar IDs salvos. O manifesto reproduzível está em `src/data/inventory_catalog_manifest_5e_2014.json`.
- Progressão de espaços de magia, XP, requisitos de multiclasse e Dados de Vida são lidos do catálogo de classes/progressão local; os cálculos e o modelo de persistência permanecem em funções TypeScript.
- Nenhum dado de personagem foi migrado ou regravado. `characters.sheet`, os IDs antigos de magias, moedas, inventário, recursos, subclasses e escolhas permanecem compatíveis. Supabase, autenticação e permissões não foram alterados.
- Não há chamadas de rede para `api.open5e.com` ou funções de consulta Open5e no código. O valor `origin: "open5e"` e o formato `open5e:srd-2014:<key>` continuam apenas como formato legado de persistência, para que fichas existentes continuem carregando.

## Arquivos

**Novos catálogos:** `spells_5e_2014.json`, `classes_5e_2014.json`, `races_5e_2014.json`, `backgrounds_5e_2014.json`, `feats_5e_2014.json`, `equipment_5e_2014.json`, `rules_reference_5e_2014.json`, `class_resources_5e_2014.json`.

**Catálogos ampliados:** `subclasses_5e_2014_phb_xanathar.json` (conteúdo existente de características incorporado), `magicItems_5e_2014.json` (união do conjunto SRD com todos os registros legados).

**Camada de dados atualizada:** `classCatalog.ts` (novo), `spellCatalog.ts` (novo), `subclassFeatures.ts`, `characterOptions.ts`, `resourceCatalog.ts`, `spellSlots.ts`, `multiclass.ts`, `hitDice.ts`, `inventory.ts`, `equipmentStats.ts`, `magicItemCatalog.ts`, `App.tsx`, `ClassFeatures.tsx`, `SpellSearch.tsx`, `SpellCard.tsx`.

**Removidos:** `open5e.ts` e `open5eClasses.ts`, que faziam consultas de regras à API.

## Limitações

- A auditoria confere estrutura, contagens, unicidade e cobertura de IDs do conjunto de dados auxiliar; não substitui uma conferência humana de cada regra com o SRD oficial.
- Os 373 registros PHB/XGE preservam os dados e resumos anteriores; todas as descrições completas adicionadas permanecem em inglês. Todos continuam em estado `review-mechanics`; a contagem e a presença do texto não provam equivalência mecânica.
- A fonte auxiliar tem conteúdo de origem/licença própria conforme seu README. Para redistribuição ou publicação, a atribuição e as condições de licença devem ser revisadas além da licença do código do repositório.
- Catálogos JSON maiores aumentam o bundle inicial. O build atual emite aviso de chunk JavaScript acima de 500 kB; otimização de carregamento sob demanda ficou fora da migração para não redesenhar fluxos.
- Antecedentes e talentos permanecem limitados ao conteúdo disponível no SRD 5.1 usado; este catálogo não representa todos os livros oficiais da mesa.


### Wikidot e licença

As 71 páginas foram consultadas e as 373 descrições foram associadas pelo título da característica, contexto da página, nível e estruturas de opções. Páginas usadas são as URLs em descriptionSource de cada registro. O rodapé dessas páginas declara CC BY-SA 3.0; os Termos do site também declaram que contribuições de usuários são licenciadas sob MIT. Para evitar atribuir a licença MIT do site a conteúdo de terceiros, a atribuição de cada descrição registra CC BY-SA 3.0 e a permissão não comercial relatada pelo usuário. Não foram consultadas páginas de subclasses de 2024, UA ou fontes fora do catálogo PHB/XGE existente. A decisão sobre redistribuição externa continua sujeita aos limites da autorização do usuário e às condições CC BY-SA aplicáveis.



