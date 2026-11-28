# Problemas, riscos e pendências pré-lançamento

Escopo e datas conforme [auditoria funcional](./pre-release-functional-audit.md). “Confirmado” significa observável no código/dados ou reproduzido nos comandos locais; risco não reproduzido é separado. Nenhum problema foi corrigido nesta auditoria.

## Atualização de status — 28/11/2026

Os apontamentos de inventário abaixo foram resolvidos nesta reconciliação: P1.2 (suite), P2.1 (nome duplicado) e P2.3 (contagem/proveniência). O conteúdo original permanece abaixo como histórico da auditoria de 27/11/2026. Consulte [`inventory-catalog-reconciliation.md`](./inventory-catalog-reconciliation.md) para evidências atuais. As demais pendências continuam abertas.

## P0 — Bloqueadores confirmados

**Nenhum P0 foi confirmado por evidência disponível.** Isso não confirma segurança do banco: RLS, autorização e RPCs remotas não foram acessíveis e são pendências essenciais antes de publicação.

## P1 — Corrigir ou aceitar formalmente antes de publicar

### P1.1 — A CA automática omite fórmulas de classe/subclasse/raça

- **Problema:** `calculateArmorClass` recebe apenas modificador de Destreza e itens. Não recebe classe, subclasse ou raça; por isso calcula 10 + Destreza sem armadura (mais itens compatíveis), mesmo para personagens cuja característica altera a CA.
- **Evidência:** chamada em `src/App.tsx` calcula com `calculateArmorClass(Math.floor((attributes.dexterity - 10) / 2), inventory.items)`; assinatura em `src/lib/armorClass.ts` é `calculateArmorClass(dexterityModifier, items)`. O código também exibe aviso sobre regras diferentes de Unarmored Defense para Barbarian/Monk, sem usar essas regras no cálculo.
- **Impacto:** resultado incorreto para Bárbaro e Monge sem armadura e para fontes reconhecidas de CA natural/resiliência que o catálogo não modela. Não afeta a edição de PV ou os dados salvos.
- **Como verificar:** ficha sem armadura de Bárbaro com Constituição acima de 10 ou Monge com Sabedoria acima de 10; comparar o número exibido com a fórmula aplicável de 2014. Também verificar personagem com fonte racial/classe de CA alternativa.
- **Recomendação:** modelar modos de CA por regras explicitamente reconhecidas e mostrar qual fórmula está ativa; manter escolha manual para casos não modelados. Não empilhar modos incompatíveis.
- **Esforço:** médio. **Confiança:** alta.

### P1.2 — `npm test` encerra com falha por expectativas de catálogo incompatíveis com os JSON atuais

**Status atual: RESOLVIDO.** As expectativas foram substituídas por verificações derivadas do manifesto de cobertura, sem apagar registros. Em 28/11/2026, `npm.cmd test` passou 53/53.

- **Problema:** a suíte disponível retorna exit 1 e quatro testes quebram em assertions rígidas de contagem/fonte/filtro.
- **Evidência:** `tests/inventory.test.mjs` linhas próximas a 119, 144, 173 e 191. Execução atual: 49 testes, 45 passados e 4 falhados. O JSON tem 40 armas (teste espera 37), 13 armaduras + 1 escudo, 376 itens mágicos (teste espera 95), pesos ausentes registrados e itens adicionais como `srd-cloak-*`; a busca por “cloak” retorna mais resultados que os dois IDs anteriores esperados.
- **Impacto:** o comando padrão de teste não pode ser usado como sinal verde de release e o CI, se executar `npm test`, deve falhar. A evidência aponta sobretudo expectativas de catálogo antigas; isso não prova que cada registro adicionado esteja correto.
- **Como verificar:** `npm.cmd test`; inspecionar as assertions de `tests/inventory.test.mjs` e compará-las a `src/data/equipment_5e_2014.json` e `src/data/magicItems_5e_2014.json`.
- **Recomendação:** revisar a origem e as contagens atuais e atualizar os testes (ou catálogo, se os dados estiverem incorretos) em tarefa de implementação separada; não afrouxar assertions sem validação de conteúdo.
- **Esforço:** baixo/médio. **Confiança:** alta.

### P1.3 — Autorizações Supabase críticas não puderam ser auditadas

- **Problema:** não há no workspace SQL de RLS, schema, funções `create_campaign`/`join_campaign` ou políticas para as tabelas consultadas. O frontend depende dessas políticas para isolar campanhas, personagens e JSONB privados.
- **Evidência:** só há chamadas clientes em `src/App.tsx`; não há diretório de migrations/schema nesta árvore. Ambiente de auditoria não disponibiliza console/projeto Supabase. Nenhum valor secreto foi lido ou registrado.
- **Impacto:** sem revisão de RLS não é possível afirmar que usuário não lê/altera fichas de outra campanha ou que chamadas por ID estejam autorizadas. É uma pendência de evidência, não uma vulnerabilidade confirmada.
- **Como verificar:** revisar no Supabase as policies de `campaign_members`, `campaigns` e `characters`, grants e as definições/SECURITY DEFINER/search_path das duas RPCs; executar testes com duas contas e papéis distintos.
- **Recomendação:** obter revisão documentada de RLS/RPC e testes cruzados antes da publicação. A chave `VITE_SUPABASE_PUBLISHABLE_KEY` é chave cliente; a proteção depende de RLS.
- **Esforço:** médio. **Confiança:** alta quanto à lacuna de auditoria; desconhecida quanto ao estado remoto.

### P1.4 — Escopo da permissão de conteúdo de subclasses precisa ser compatível com a distribuição da versão

- **Problema:** o catálogo traz 373 descrições completas extraídas de páginas Wikidot, com `descriptionLicense` informando CC BY-SA 3.0 e permissão relatada pelo usuário para uso não comercial em mesa privada. Isso não comprova, no repositório, permissão para redistribuir publicamente o bundle inteiro.
- **Evidência:** `src/data/subclasses_5e_2014_phb_xanathar.json` contém o aviso de licença e as descrições com `descriptionSource`; `docs/catalog-coverage-report.md` registra a permissão verbal informada e a licença do rodapé. Nenhum documento da autorização está arquivado neste workspace.
- **Impacto:** uma publicação pública pode exceder o escopo de uma autorização de uso em mesa privada. A exigência de atribuição/compartilhamento aplicável também precisa ser confirmada.
- **Como verificar:** revisar autorização e termos aplicáveis ao modo real de disponibilização (privado para a mesa ou público), preservando atribuição e avisos requeridos.
- **Recomendação:** confirmar por escrito que o escopo da licença cobre o build e seus usuários antes de disponibilizar publicamente; se o produto continuar estritamente privado, registrar esse limite de acesso.
- **Esforço:** baixo/médio. **Confiança:** alta quanto à ausência de evidência no workspace; não é parecer jurídico.

## P2 — Importante, pode ser resolvido em etapa próxima

### P2.1 — Inventário de itens mágicos pode apresentar nomes duplicados

**Status atual: RESOLVIDO na apresentação.** Os IDs `potion-of-healing` e `srd-potion-of-healing-common` continuam aceitos; a busca/catálogo mostra uma opção canônica e a camada de exibição resolve o ID alternativo. Instâncias salvas não são migradas. Os campos mais ricos do canônico incluem peso conhecido e healing estruturado; o registro alternativo mantém os dados-fonte e seu peso desconhecido.

- **Problema:** dois IDs distintos no JSON local têm o mesmo nome “Potion of Healing” (`potion-of-healing` e `srd-potion-of-healing-common`). A validação atual só rejeita IDs duplicados, não nomes/entradas equivalentes. O catálogo do modal pode apresentar duas opções visualmente idênticas.
- **Evidência:** agrupamento do array `items` em `src/data/magicItems_5e_2014.json` por nome normalizado encontra o par; `magicItemCatalog.ts` valida unicidade de `id`.
- **Impacto:** jogador pode escolher um registro diferente sem perceber; os metadados e IDs de instância divergem. Não há perda de dados comprovada.
- **Como verificar:** abrir Inventário > Itens mágicos e buscar `Potion of Healing`.
- **Recomendação:** confirmar qual ID preserva dados legados, consolidar apresentação ou desambiguar nomes sem perder referências existentes.
- **Esforço:** baixo. **Confiança:** alta.

### P2.2 — Documentação descreve integração antiga da Open5e

- **Problema:** `README.md` diz que busca consulta Open5e V2 e classes/raças são lidas da API; o código atual pesquisa catálogo JSON local. O relatório de cobertura atual diz que não há chamada de API.
- **Evidência:** `README.md` seções “Magias da ficha” e “Subclasses”; `src/lib/spellCatalog.ts` importa `spells_5e_2014.json`; varredura de `fetch`, Axios e endpoints Open5e em `src/` não encontrou cliente de API. `origin: 'open5e'` e prefixo ID sobrevivem como compatibilidade de dados.
- **Impacto:** onboarding e preparo de ambiente podem partir de premissa errada; histórico de origem fica confuso.
- **Como verificar:** comparar README com imports/chamadas atuais.
- **Recomendação:** atualizar o guia de operação em tarefa própria e explicar os IDs legados.
- **Esforço:** baixo. **Confiança:** alta.

### P2.3 — Relatório de cobertura de itens mágicos não coincide com contagem/prefixos observados

**Status atual: RESOLVIDO quanto à reconciliação reproduzível; origem de 14 registros continua pendente.** A contagem 362+14 é derivada da presença de `sourceRecord` (com `sourceId` correspondente) e da ausência dele, não do prefixo do ID. Os 14 sem `sourceRecord` estão classificados como proveniência individual indeterminada.

- **Problema:** `docs/catalog-coverage-report.md` declara 362 registros SRD + 14 legados. O JSON atual tem 376 IDs únicos: 281 IDs `srd-*` e 95 IDs sem esse prefixo, dos quais ao menos um duplica o nome de um registro `srd-*`; `isCompleteSrdCatalog` permanece `false`. Não é possível derivar a afirmação 362+14 da organização atual sem uma lista de origem/IDs documentada.
- **Impacto:** cobertura e completude não podem ser afirmadas com confiança só pelo relatório; há divergência que os testes antigos também evidenciam.
- **Como verificar:** comparar manifest de IDs upstream, `sourceId`, `sourceRecord`, campos de licença e os 376 IDs do catálogo.
- **Recomendação:** produzir manifest/critério reproduzível para distinguir registros importados e legados e corrigir documentação/testes após a verificação da origem.
- **Esforço:** médio. **Confiança:** alta sobre a discrepância textual/estrutural; média sobre cobertura SRD efetiva.

### P2.4 — Bundle inicial grande

- **Problema:** Vite emite warning de chunk JavaScript acima do limite padrão.
- **Evidência:** build atual informa JS minificado de aproximadamente 2,37 MB (gzip ~473 kB); vários catálogos são importados estáticamente.
- **Impacto:** download/inicialização podem ser lentos em celulares ou redes limitadas.
- **Como verificar:** observar o relatório do `npm run build` e medir carregamento em rede móvel.
- **Recomendação:** medir LCP/transferência em host real e considerar carregamento sob demanda de catálogos/painéis, sem presumir que o tamanho sozinho inviabilize uso.
- **Esforço:** médio/alto. **Confiança:** alta quanto ao tamanho; impacto real precisa de medição.

### P2.5 — Estado de ficha usa salvamento manual e não possui proteção de concorrência

- **Problema:** magias, inventário, recursos e demais campos alteram estado local; só persistem pelo botão global. UPDATE lê `sheet`, mescla e depois grava o objeto completo sem `updated_at` condicional nem versão.
- **Evidência:** instruções visíveis em `SpellSearch.tsx`; `saveCharacter` em `App.tsx` faz SELECT seguido de UPDATE do JSONB.
- **Impacto:** sair sem salvar perde mudanças locais; duas sessões concorrentes podem sobrescrever atualizações recentes de campos não sincronizados. A interface atual mostra mensagem do salvamento, mas não foi testada manualmente a navegação/fechamento.
- **Como verificar:** editar em duas janelas; salvar uma e depois a outra. Também alterar dado e navegar/sair sem salvar.
- **Recomendação:** avaliar confirmação de alterações pendentes e controle otimista de versão/serialização em tarefa posterior.
- **Esforço:** médio. **Confiança:** alta sobre comportamento estrutural; concorrência não reproduzida.

### P2.6 — Não há verificação de interface/fluxos completos

- **Problema:** suíte é Node sobre helpers e dados; não existe ferramenta de teste DOM/browser declarada em `package.json` nem teste E2E. Nenhuma checagem real de celular/tablet, autenticação, CRUD remoto, navegação por teclado ou reload foi executada.
- **Impacto:** erros de renderização, CSS, RLS, integrações assíncronas e persistência podem passar em build/unit tests.
- **Como verificar:** executar checklist manual `pre-release-manual-checklist.md` e criar ambiente de staging isolado quando autorizado.
- **Recomendação:** concluir checklist manual e, conforme criticidade, adicionar testes de integração/E2E numa etapa separada.
- **Esforço:** médio. **Confiança:** alta.

## P3 — Opcional

- Dividir bundles/catálogos para reduzir custo inicial depois de medir em dispositivos reais.
- Melhorar avisos de lint `react(set-state-in-effect)` depois de confirmar que os efeitos permanecem idempotentes.
- Evoluir traduções para conteúdo de magia/subclasse; atualmente a busca por magia usa o nome inglês do catálogo e a descrição de habilidade está em inglês.
- Expandir busca/filters e acessibilidade visual conforme feedback, sem confundir melhoria futura com falha funcional comprovada.

## Funcionalidades incompletas relevantes

- Perícias além de Percepção, salvaguardas e aplicação de proficiências não formam um módulo completo.
- Raças, backgrounds e feats são dados de catálogo; não há seleção/gestão completa de background/feats nem aplicação automática de características raciais.
- Recursos de classe cobrem uma seleção explícita, não todas as características, usos especiais e exceções de 2014. Não há aplicação automática de efeitos de combate.
- Magias conhecidas/preparadas não têm estados separados, conjuração não consome slot automaticamente e fontes de magia sem classe reconhecida não recebem CD calculada.
- Muitos efeitos de itens mágicos, cargas e requisitos são apenas exibidos; poucos campos mecânicos estruturados alteram CA ou carga.
- Não há recuperação de sessão/permissões, RLS ou restrições SQL verificáveis no repo.
