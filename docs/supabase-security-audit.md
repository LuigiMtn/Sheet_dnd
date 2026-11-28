# Auditoria de segurança do Supabase

**Data:** 28/11/2026  
**Escopo:** revisão estática do frontend e dos artefatos locais. Nenhuma consulta remota foi executada; nenhum dado privado, arquivo `.env` ou credencial foi lido; nenhum arquivo de aplicação ou configuração Supabase foi alterado.

## Resultado executivo

Não há evidência local suficiente para confirmar ou negar a segurança das políticas RLS, grants ou RPCs. Não foi encontrada pasta `supabase/`, migration, dump de esquema ou definição SQL de `create_campaign` e `join_campaign`. O estado remoto permanece desconhecido.

Não foi confirmada vulnerabilidade P0. Permanecem riscos e lacunas P1, sobretudo a falta de evidência de isolamento no banco e a solicitação de `characters.sheet` para todos os personagens da campanha na tela de jogador. Essa solicitação do frontend, por si só, não prova que o banco autoriza o acesso.

## Arquitetura observada

- `src/lib/supabase.ts` cria o cliente com `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`; a chave publishable é enviada ao navegador e não substitui autorização por RLS.
- `src/App.tsx` usa Supabase Auth e acessa `campaign_members`, `campaigns`, `characters` e duas RPCs.
- Foi encontrado `.env.local` pelo nome. Seu conteúdo não foi lido nem copiado para este relatório.
- `vite.config.ts` define apenas o `base` e o plugin React. Não há separação de endpoints dev/prod explícita nesse arquivo; configuração de deploy externo não foi auditada.
- Busca textual por `service_role` e `SUPABASE_SERVICE_ROLE` em `src` e `dist` não encontrou ocorrências. Uma varredura adicional do bundle encontrou apenas o literal `sb_secret_` isolado (marcador usado pelo SDK), não um valor com formato de chave secreta; padrões de chave secreta completa e token JWT não corresponderam. Isso é uma checagem heurística, não prova independente sobre todos os artefatos, configs externas ou segredos arbitrários.
- O bundle atual em `dist` foi verificado sem imprimir valores de ambiente ou segredos.

## Operações observadas no frontend

| Entidade/operação | Campos e filtros observados | Identidade envolvida | Autorização que precisa existir no banco | Risco se autorização estiver ausente/incorreta |
|---|---|---|---|---|
| Auth: `getUser`, `onAuthStateChange` | Lê usuário/sessão atual | Sessão Supabase | Fluxo Auth do projeto | Estado de interface incorreto se a sessão falhar; não concede acesso por si só |
| Auth: `signUp` | Email, senha e metadado de nome | Nova conta | Configuração Auth, confirmação e limites do projeto | Cadastro abusivo ou exposição de erros se controles remotos forem inadequados |
| Auth: `signInWithPassword`, `signOut` | Email/senha; encerra sessão | Usuário | Auth | Riscos dependem de configuração Auth; não examinada remotamente |
| `campaign_members` SELECT | `campaign_id, role`; sem filtro `.eq()` explícito | Usuário autenticado implícito na sessão | SELECT restrito aos vínculos que `auth.uid()` pode consultar | Leitura de membership e papel de outras pessoas/campanhas |
| `campaigns` SELECT | `id, name, invite_code`; `.in('id', ids)` com IDs obtidos de memberships | Usuário autenticado | SELECT apenas de campanhas permitidas e política para convite | Enumerar metadados ou expor código de convite; `.in()` não é controle de acesso |
| RPC `create_campaign` | Parâmetro `p_name`; sem ID/papel enviados pelo cliente | Sessão Auth implícita | EXECUTE restrito ao papel correto; função deve derivar criador de `auth.uid()` e atribuir papel no servidor | Criação em nome de outro usuário, papel indevido ou execução anônima se a função/grants permitirem |
| RPC `join_campaign` | Parâmetro `p_code`; sem papel/usuário enviados pelo cliente | Sessão Auth implícita | EXECUTE autenticado; validar código, criar papel de jogador e evitar duplicação no servidor | Ingresso indevido, escalonamento de papel, enumeração de códigos ou participação duplicada |
| `characters` SELECT — jogador | `id, user_id, name, class_name, level, sheet`; `.eq('campaign_id', campaignId)`, ordenado por nome | `campaignId` escolhido pela aplicação; sessão Auth | SELECT de linhas conforme modelo escolhido (próprio personagem ou participantes da campanha) | Se a política permitir todos os personagens da campanha, cada jogador poderá receber o JSON completo de outras fichas |
| `characters` SELECT — mestre | `id, user_id, name, class_name, level`; filtro por `campaign_id`, ordenado por nome | `campaignId` escolhido pela aplicação; sessão Auth | SELECT de campanhas que o mestre administra | Leitura de linhas fora da campanha se política não validar vínculo/ownership |
| `characters` SELECT para salvar | `sheet`; `.eq('id', myCharacter.id).single()` | `myCharacter` escolhido a partir dos dados carregados por `user_id === user.id` | SELECT do próprio personagem | ID e filtro cliente são manipuláveis; RLS deve validar propriedade |
| `characters` UPDATE | `name, class_name, level, sheet, updated_at`; `.eq('id', myCharacter.id)` | `user.id` é usado na busca prévia, mas não enviado como condição do UPDATE | UPDATE apenas do proprietário autorizado; proteger `user_id` e `campaign_id` de alterações diretas; validar destino/campanha | Alteração de personagem alheio ou de colunas protegidas via chamada direta à API |
| `characters` INSERT | `campaign_id, user_id, name, class_name, level, sheet`; `user_id` preenchido pelo cliente com `user.id` | Sessão atual e IDs no corpo | INSERT deve verificar `user_id = auth.uid()` e participação/autoridade na campanha; restrição de unicidade se exigida pelo modelo | Cliente pode enviar outro proprietário ou campanha se confiar-se no corpo sem policy/constraint |
| DELETE | Nenhuma operação `.delete()` encontrada em `src` | — | Não se aplica ao fluxo atual observado | Não existe fluxo de exclusão no frontend; isso não prova ausência de DELETE via API se grants/RLS permitirem |

### Isolamento de `characters.sheet`

O painel mestre seleciona somente colunas-resumo, mas o fluxo de jogador seleciona `sheet` em todas as linhas retornadas para a campanha. Uma policy RLS decide acesso à linha; ela não oculta colunas de uma linha autorizada. Portanto, se jogadores só devem ver a própria ficha, a consulta atual é incompatível com essa intenção caso o SELECT por linha permita todas as fichas da campanha. Se a mesa pretende que jogadores vejam fichas completas uns dos outros, documentar essa decisão. O estado remoto e a intenção do produto não foram inferidos.

## Banco, RLS, policies, grants e RPCs

| Item | Resultado desta auditoria |
|---|---|
| Tabelas/colunas/chaves/constraints reais | Não verificadas; sem esquema local ou consulta remota |
| RLS nas tabelas `campaigns`, `campaign_members`, `characters` | Não verificada; não afirmar habilitada ou desabilitada |
| Policies e expressões `USING`/`WITH CHECK` | Nenhuma definição local encontrada; remoto pendente |
| Grants de tabelas e schemas | Não verificados |
| `create_campaign` e `join_campaign`: corpo, owner, parâmetros, retorno, grants | Chamadas do cliente confirmadas; definições SQL remotas indisponíveis |
| `SECURITY DEFINER`/`INVOKER`, `search_path`, uso de `auth.uid()` | Não verificados |
| Privilégios excessivos | Nenhum confirmado; não verificável sem grants remotos |

## Achados classificados

### P0 — Vulnerabilidades confirmadas

Nenhuma confirmada com a evidência disponível. Isso não equivale a aprovação de segurança.

### P1 — Pendências essenciais / riscos relevantes

1. **Isolamento RLS, grants e RPCs sem evidência remota.** Não é possível garantir que usuários externos não consultem/alterem campanhas e fichas, nem que as RPCs impeçam escalonamento de papel. Evidência: ausência de SQL local; as chamadas cliente existem em `src/App.tsx`.
2. **Escopo de leitura de fichas precisa ser decidido e testado.** Jogadores solicitam `sheet` para todos os personagens retornados da campanha. A seleção de colunas do painel mestre não restringe o que um usuário autorizado pode selecionar diretamente. Confirmar se o compartilhamento integral é intencional; se não for, avaliar endpoint/view com privilégio mínimo após revisão e autorização separadas.
3. **Códigos de convite são incluídos no SELECT de campanhas para membros.** Verificar no banco e com a mesa se todo membro deve poder obter/repassar o código. Não é vulnerabilidade confirmada sem definição do modelo de convite.
4. **Políticas de identidade/colunas críticas precisam ser comprovadas.** O cliente envia `user_id` e `campaign_id` ao inserir e faz UPDATE filtrado por `id`; filtros do frontend são contornáveis. RLS, constraints e grants precisam impor a autorização independentemente do cliente.

### P2 — Robustez

1. **Concorrência no JSONB.** O salvamento lê `sheet`, mescla localmente e grava o objeto inteiro; o filtro do UPDATE é apenas `id`. `updated_at` é atualizado, mas não é usado como condição/versionamento. Duas sessões podem sobrescrever alterações. Não há detecção de conflito ou recuperação local confirmada nesse fluxo.
2. **Mensagens de RPC são encaminhadas à interface.** Erros de `join_campaign` e `create_campaign` são apresentados ao usuário; sem o código SQL não se pode verificar se detalhes internos ou existência de códigos são revelados.
3. **Configuração dev/prod externa não auditada.** O arquivo Vite não separa projetos; não se inspecionaram painel, hospedagem ou secrets do CI.

## Recomendações e evidências pendentes

1. Executar `docs/supabase-security-inspection.sql` no SQL Editor do projeto correto, com uma conta administrativa autorizada, e guardar os resultados em local privado. Não copiar definições com segredos para tickets públicos.
2. Revisar manualmente as policies/grants para que o banco valide `auth.uid()`, membership, papel e vínculo com campanha em SELECT/INSERT/UPDATE/DELETE e EXECUTE das RPCs.
3. Decidir formalmente se jogadores podem ler o JSONB completo de outros personagens; não presumir que a consulta-resumo do mestre seja uma barreira de colunas.
4. Fazer o roteiro de três contas somente em staging com personagens fictícios; registrar status HTTP/SQL e identidade, sem dados reais.
5. Rever concorrência do salvamento em trabalho separado; esta auditoria não altera o fluxo.

## Limitações

Auditoria estática do workspace em 28/11/2026. Não houve acesso ao dashboard/API/SQL remoto, testes com usuários, inspeção de configuração de Auth, deploy, CI, logs, backup ou tráfego. O arquivo `.env.local` foi identificado apenas pelo nome e não foi aberto. Não foram alterados frontend, banco, policies, RPCs ou configuração.

**Segurança do banco ainda não validada: auditoria estática concluída, inspeção remota pendente.**
