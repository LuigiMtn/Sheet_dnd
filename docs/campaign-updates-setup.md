# Atualizações da campanha — ativação manual

## Estado

O frontend lê e grava `public.campaign_updates` pela sessão Supabase autenticada. A tabela e suas políticas ainda precisam ser criadas no projeto remoto. Até a migration ser aplicada, a aba deve mostrar o erro retornado pelo Supabase e o recurso não está pronto para uso. O trigger grava `author_name` a partir do `display_name` da sessão Auth (ou um rótulo genérico), sem confiar num nome enviado pelo navegador; o email não é exposto.

O esquema remoto não foi inspecionado nesta tarefa. O preflight da migration exige `campaigns.id UUID` e `campaign_members(campaign_id UUID, user_id UUID, role)`; confirme esses nomes e que os papéis são `master` e `player` antes de aplicá-la. Se o banco tiver nomes ou tipos diferentes, adapte e revise as policies primeiro. O preflight também para se `campaign_updates` já existir.

## Aplicação manual

1. Faça backup apropriado do projeto Supabase e abra o projeto correto.
2. No SQL Editor, revise `supabase/migrations/20261128_campaign_updates.sql` junto com as policies existentes de `campaign_members`.
3. Confirme que usuários autenticados podem consultar sua própria linha de membership dentro das policies. As policies desta tabela consultam `campaign_members`; não devem depender de uma policy recursiva.
4. Execute a migration manualmente. Não é chamada pelo aplicativo.
5. Confira a tabela, o índice, o trigger, grants e quatro policies (`SELECT`, `INSERT`, `UPDATE`, `DELETE`) no painel Supabase.
6. Valide com contas separadas antes de liberar o recurso.

## Testes remotos obrigatórios

- Mestre da campanha A publica conteúdo normal e de 500 caracteres; conteúdo vazio ou acima do limite é rejeitado.
- Mestre edita apenas uma publicação própria; `updated_at` muda e autor/campanha/data original não podem ser falsificados.
- Mestre exclui publicação própria após confirmação no app.
- Outro mestre não consegue editar/excluir publicação alheia.
- Jogador da campanha A lê, mas tentativas diretas de inserir/editar/excluir são negadas pelo banco.
- Usuário sem membership e participante da campanha B não conseguem ler nem alterar publicações da campanha A.
- A listagem retorna primeiro 20 e continua corretamente por paginação, em ordem decrescente.
- Teste as operações também diretamente com JWT de cada papel, não apenas pela interface.

Os testes locais não provam isolamento remoto nem que as policies foram instaladas. Confirme tudo em staging no projeto e com usuários de teste antes de considerar o recurso ativo.
