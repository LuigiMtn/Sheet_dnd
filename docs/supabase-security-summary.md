# Resumo executivo — auditoria de segurança Supabase

**Data:** 28/11/2026  
**Escopo concluído:** auditoria estática do cliente frontend e preparação de consultas de metadados e checklist. Nenhuma conexão ou consulta remota foi realizada; nenhuma alteração no Supabase ou no frontend.

## Estado

**Inconclusivo para publicação.** Não há vulnerabilidade P0 confirmada, mas RLS, policies, grants, isolamento e RPCs não puderam ser verificados. A ausência de falha confirmada não é aprovação do banco.

## Conclusões

- RLS confirmada: **nenhuma tabela**; o estado real de `campaigns`, `campaign_members` e `characters` é desconhecido.
- Policies inspecionadas: **nenhuma**; não há migrations/schema local e não houve inspeção remota.
- RPCs verificadas: **nenhuma definição**; o frontend chama `create_campaign(p_name)` e `join_campaign(p_code)`.
- Privilégios excessivos confirmados: **nenhum**; grants não disponíveis.
- Vulnerabilidades comprovadas: **nenhuma com as evidências acessíveis**.
- Risco para confirmar: a consulta de jogador pede `sheet` em todos os personagens da campanha. RLS filtra linhas, não colunas; é necessário decidir se esse compartilhamento é pretendido e validar a policy.
- O cliente usa variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`. Busca textual não encontrou `service_role`; o bundle contém somente o marcador literal `sb_secret_`, sem correspondência para uma chave secreta completa ou token JWT nos padrões verificados. `.env.local` não foi aberto.
- O fluxo de salvamento substitui o JSONB mesclado e não usa `updated_at` como controle otimista; há risco estrutural de sobrescrita concorrente (P2).

## Antes de publicar

1. Executar e revisar `supabase-security-inspection.sql` com acesso administrativo autorizado ao projeto correto.
2. Confirmar policies/grants para ownership, membership, papel, campanha, colunas críticas e execução autenticada das RPCs.
3. Definir se jogadores podem ler fichas completas de outros personagens.
4. Concluir `supabase-security-manual-checklist.md` em staging com três contas.

**Segurança do banco ainda não validada: auditoria estática concluída, inspeção remota pendente.**
