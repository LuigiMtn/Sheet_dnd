# Plano de publicação — beta fechado do Sheet D&D

**Revisado em:** 28/11/2026  
**Classificação:** **BLOQUEADO** — não publicar até concluir os itens de segurança e integridade listados abaixo. Esta preparação não executou deploy, push, commit nem alterações no Supabase.

## 1. Estado atual

- Aplicação React + TypeScript + Vite, com Supabase Auth e dados remotos.
- `npm test`: **aprovado**, 55 testes, 0 falhas.
- `npm run build`: **aprovado**; gera `dist/`. Vite reporta bundle JavaScript de aproximadamente 2,48 MB (494,64 kB gzip), acima do limite padrão de 500 kB minificados. É um aviso de desempenho, não falha de build.
- `npm run lint`: exit 0; há três avisos `react(set-state-in-effect)` em `src/App.tsx` (linhas atuais 304, 385 e 494). Não foram identificados erros de lint.
- Configuração local usa `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`; ambas as variáveis existem em `.env.local` e têm valor não vazio. Os valores não foram exibidos nem copiados para este documento.
- O valor local da chave não correspondeu aos padrões verificados para `service_role`/chave `sb_secret_`; o bundle atual também não correspondeu aos padrões de segredo completo ou JWT verificados. A chave publishable/anon é pública por definição. A varredura é heurística, não uma inspeção de todas as configurações externas.
- `.gitignore` ignora `*.local`, que abrange `.env.local`. Como esta pasta não contém `.git` e não é reconhecida pelo Git, não foi possível verificar branch, remotes, histórico, arquivos rastreados ou se algum segredo já foi enviado anteriormente.
- Não há arquivo local de configuração de provedor, pipeline de deploy, domínio ou variáveis de hospedagem.

## 2. Verificações aprovadas

| Verificação | Resultado e evidência |
|---|---|
| Suíte local | Aprovada: 55/55 (`npm test`) em 28/11/2026. São testes Node de regras/helpers e catálogos; não comprovam integração remota. |
| Build de produção | Aprovado: `tsc -b && vite build`; saída em `dist/`. Permanece aviso de tamanho do bundle. |
| Lint | Executou sem falha; três avisos React persistem. |
| Variáveis locais | Os dois nomes necessários estão presentes e não vazios; valores foram mantidos privados. Isso não verifica os valores configurados no provedor de produção. |
| Chave privilegiada | Busca heurística local não encontrou candidato de chave privilegiada no `.env.local` analisado em memória nem no bundle. Isso não prova que não houve exposição em histórico Git, logs, outros arquivos ou configurações externas. |
| Proteção contra conflito na aplicação | Código atual faz pré-leitura e UPDATE condicional por `id` + `updated_at`, recebendo a linha gravada; protege concorrência entre escritores que avançam esse marcador. Teste real entre sessões e comportamento de todos os escritores ainda pendentes. Ver [`character-save-safety.md`](./character-save-safety.md). |

## 3. Bloqueios essenciais

### B1 — RLS, policies, grants e RPCs não verificadas (**bloqueador**)

Não foi possível inspecionar remotamente o banco. Não há evidência de RLS habilitada nas tabelas, policies corretas ou grants mínimos. As definições e privilégios de `create_campaign` e `join_campaign` também não estão no workspace. Portanto, não se pode confirmar isolamento entre mestres, jogadores e contas externas.

**Necessário:** responsável autorizado executar e revisar [`supabase-security-inspection.sql`](./supabase-security-inspection.sql) no projeto correto, validar as policies/grants/RPCs e concluir os testes com três contas descritos em [`supabase-security-manual-checklist.md`](./supabase-security-manual-checklist.md). Sem isso, não liberar para amigos com dados reais.

### B2 — Privacidade de `characters.sheet` precisa de decisão e prova (**bloqueador**)

A tela do jogador solicita `sheet` em todas as linhas de personagens da campanha. A RLS decide acesso à linha, não às colunas. Não se confirmou se jogadores podem ver a ficha integral uns dos outros. Definir esse comportamento e testá-lo por API sob sessões separadas; a seleção resumida da tela do mestre não é uma barreira de segurança.

### B3 — Concorrência remota ainda não testada (**bloqueador de integridade até validar**)

A comparação condicional é atômica para sessões desta aplicação porque cada UPDATE avança o marcador. Ainda não se verificaram triggers, outros escritores, grants de `UPDATE ... RETURNING` ou teste de duas sessões. Se houver outros writers que não avancem `updated_at`, será necessário adotar a proposta transacional revisada em [`character-save-concurrency-proposal.sql`](./character-save-concurrency-proposal.sql), após autorização — não executar automaticamente.

### B4 — Beta fechado ainda não está imposto (**bloqueador operacional**)

O frontend oferece cadastro por email/senha. Não foi possível verificar se Supabase Auth aceita cadastros públicos. Uma URL não divulgada não restringe acesso. Para um grupo pequeno, avaliar no painel Supabase desativar novos cadastros públicos e convidar individualmente os participantes por mecanismo administrativo suportado; validar que convites e confirmação redirecionam ao endereço correto. Alternativas exigem uma allowlist no servidor/RLS ou uma camada de acesso do host, mas não foram implementadas. Mesmo com senha no host, RLS continua obrigatória.

### B5 — Hospedagem, branch e domínio não identificados (**bloqueador operacional**)

Esta pasta não é um checkout Git reconhecido; não foi possível descobrir remote, branch de publicação ou histórico. Não há config de Vercel, Netlify, Cloudflare Pages, GitHub Actions/Pages, Firebase, Render ou outro host. Nenhum domínio foi encontrado.

## 4. Configuração e compatibilidade

- `package.json`: `build` executa `tsc -b && vite build`; `preview` executa `vite preview`.
- Vite usa `base: '/Sheet_dnd/'`; a hospedagem precisa servir o app nesse caminho. Em domínio na raiz, será necessário decidir e configurar `base: '/'` em uma mudança própria antes da publicação. Não alterar até conhecer o endereço final.
- Não há referências a `BrowserRouter`, `HashRouter` ou roteadores equivalentes em `src`; o fluxo atual é uma SPA state-driven sem caminhos de rota observados. Ainda assim, verificar carregamento direto e refresh no host escolhido.
- Diretório padrão de saída Vite: `dist/`; não foi configurado `outDir` customizado.
- Variáveis necessárias no build do host: `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Somente URL do projeto e chave publishable/anon; nunca `service_role`, `sb_secret_*`, senha ou token administrativo. Variáveis `VITE_*` são incorporadas ao bundle e ficam públicas.
- `.env.local` é ignorado por `*.local`; não foi inspecionado pelo Git por falta de repositório. Confirmar que arquivos de ambiente nunca foram commitados ou publicados em outro remote.
- Supabase Auth usa `signUp` sem `emailRedirectTo`, `signInWithPassword`, `getUser` e `onAuthStateChange`. O retorno de confirmação usa a URL configurada no próprio projeto. Site URL e Redirect URLs permitidas do Supabase são configuração remota e não foram verificadas; cadastrar o URL beta exato e validar confirmação/login.
- Erros de interface são exibidos; a autenticação depende de mensagens retornadas pelo Supabase. Build/testes não exercitam sessão expirada, policies, RPCs nem rede real.

## 5. Hospedagem e passos de publicação

**Plataforma atual:** nenhuma identificada. **Domínio:** nenhum identificado. **Branch:** indisponível porque não há metadados Git nesta pasta. Não escolhi provedor arbitrariamente.

Após identificar o repositório/provedor já utilizado ou o provedor aprovado, seguir nesta ordem:

1. Confirmar o remote, branch e caminho de publicação em um checkout Git legítimo; revisar alterações locais e histórico sem expor segredos.
2. Obter aprovação do dono do beta para domínio/host e definir se a publicação ficará em `/<repo>/` (compatível com `/Sheet_dnd/`) ou na raiz (configurar `base: '/'` antes do build).
3. Criar ambiente de staging separado ou identificar claramente o projeto Supabase de beta. Cadastrar no host apenas `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` do projeto aprovado.
4. No Supabase, definir Site URL e Redirect URLs de acordo com o endereço beta; rever confirmação de email e decidir o cadastro fechado. Não divulgar acesso até validar o convite de uma conta de teste.
5. Completar B1–B3 usando o SQL de inspeção somente leitura e o checklist de segurança em staging; resolver divergências antes de usar dados de jogadores.
6. Executar no CI/host `npm ci`, `npm test`, `npm run lint` e `npm run build`; publicar como artefato estático o conteúdo de `dist/` no caminho correspondente ao `base`.
7. Fazer smoke test autenticado: abrir URL, confirmar email, entrar/sair, criar campanha, entrar por código, criar/editar ficha, recarregar, duas sessões concorrentes, papel mestre/jogador/externo, console sem erros e assets sem 404.
8. Convidar somente os amigos autorizados, compartilhar política de feedback e monitorar falhas durante o período beta.

Os passos de CLI, branch ou painel específicos do provedor ficam pendentes de identificação do remote e host; inventá-los agora seria arriscado e contrariaria a configuração existente, se houver fora deste workspace.

## 6. Cadastro restrito — opções

1. **Convites por Auth (preferível para beta pequeno):** desabilitar cadastro público no projeto Supabase e convidar emails pelo mecanismo administrativo/painel. Testar o fluxo de convite e URL de retorno. Nenhuma chave administrativa deve entrar no frontend.
2. **Allowlist no servidor:** controle de convites/usuários com verificação em RPC/RLS; requer desenho e autorização de banco, não faz parte desta tarefa.
3. **Proteção no host:** senha ou autenticação do provedor para a aplicação inteira. Pode reduzir exposição casual, mas credencial compartilhada não substitui identidade individual nem RLS; conferir compatibilidade com os redirects do Supabase.

Não foi ativada nenhuma dessas opções. A política atual de signup no Supabase é desconhecida.

## 7. Feedback dos jogadores

Para começar sem nova infraestrutura, usar um canal privado já escolhido pela mesa e pedir que cada relato siga este modelo. Não anexar tokens, senhas, códigos de convite, email de outras pessoas ou screenshots com dados de ficha; usar personagem/campanha fictícios ao reproduzir.

Funcionalidade afetada:  
Problema observado:  
Passos para reproduzir:  
Navegador e dispositivo:  
Resultado esperado:  
Resultado obtido (opcional):  
Horário aproximado (opcional):

O canal privado ainda precisa ser escolhido pelo responsável da mesa. Não existe integração de feedback no aplicativo.

## 8. Atualização e rollback

**Procedimento de atualização:** depois de escolhido o host, registrar branch/commit e build aprovados; rodar os comandos da etapa 5; guardar o artefato da versão anterior; publicar `dist/`; executar smoke tests; convidar o grupo somente após aprovação. Não atualizar banco como parte de deploy de frontend.

**Rollback:** usar o recurso de rollback do host para restaurar o artefato estático anterior conhecido como bom ou republicar o `dist` arquivado daquele build. Repetir smoke test de login e leitura de personagem. Não restaurar dump nem apagar/modificar linhas Supabase: o rollback desta aplicação deve ser somente de frontend. Se uma versão antiga for incompatível com dados novos, interromper uso e pedir revisão antes de qualquer alteração de dados.

O host ainda não foi identificado, então o comando/painel exato de rollback e retenção de artefatos precisa ser registrado quando o provedor for conhecido.

## 9. Relatórios relacionados e limitações

- [`supabase-security-summary.md`](./supabase-security-summary.md) e [`pre-release-issues.md`](./pre-release-issues.md) mantêm pendente a verificação remota de RLS/RPC; continuam válidos para esse bloqueio.
- Trechos antigos desses relatórios descrevem o salvamento anterior sem compare-and-swap. O estado do código atual está descrito em [`character-save-safety.md`](./character-save-safety.md); a garantia remota ainda requer o checklist de duas sessões e a confirmação de que todos os writers avançam `updated_at`.
- O relatório antigo de pré-lançamento registra contagens de teste e configuração da época da auditoria; para esta revisão, valem os comandos executados em 28/11/2026: 55/55 e build concluído.
- Auditoria de conteúdo/licenças da mesa, configuração do host, navegador real, Auth remoto, domínio, email, RLS/RPC e uso concorrente com jogadores continuam fora da evidência local.

## Decisão

**BLOQUEADO.** Os testes e build locais foram aprovados, mas a verificação obrigatória de RLS/RPC, o isolamento de fichas, o controle real de acesso do beta, a configuração de produção e a validação de concorrência remota não estão confirmados. Não disponibilizar ainda para amigos com dados persistentes. Concluir B1–B5 e atualizar este plano antes de mudar a classificação.
