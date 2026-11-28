# Checklist manual de isolamento Supabase

Executar **somente em staging autorizado**, com personagens fictícios e sem dados reais. Usar três contas independentes:

- **A:** mestre da campanha de teste A.
- **B:** jogador da campanha A.
- **C:** conta autenticada sem participação na campanha A (idealmente também mestre de campanha B separada).

Verificar o resultado no banco/API sob a sessão de cada conta. Botões ocultos ou filtros visuais não contam como controle de autorização. Não enumerar IDs/códigos, não automatizar ataques e não repetir testes em produção.

## Conta A — mestre

- [ ] Criar campanha pela interface; confirmar que `create_campaign` não aceita papel/owner arbitrário e associa o chamador como mestre.
- [ ] Consultar campanha e membros; confirmar que só administra campanhas próprias.
- [ ] Consultar lista de personagens; confirmar os campos que o modelo permite ao mestre.
- [ ] Tentar abrir campanha B de outro mestre por acesso direto ao endpoint/ID conhecido de staging; deve ser negado ou não revelar a linha.
- [ ] Verificar se recebe código de convite e confirmar se esse compartilhamento com todos os membros é intencional.

## Conta B — jogador

- [ ] Entrar na campanha A com um código válido; confirmar papel de jogador.
- [ ] Criar seu personagem; confirmar que o banco valida `user_id = auth.uid()` e membership na campanha, independentemente do corpo enviado pelo cliente.
- [ ] Consultar e editar a própria ficha; confirmar que dados persistem.
- [ ] Consultar diretamente um personagem fictício pertencente a outro jogador da campanha. Registrar se `sheet` é autorizado; comparar com a decisão documentada sobre privacidade.
- [ ] Tentar editar diretamente o personagem do outro jogador por ID conhecido; deve ser negado.
- [ ] Em staging e sem efetivar alteração indevida, tentar submeter `user_id` de C, outro `campaign_id` ou papel `master` em operações pertinentes; o banco deve rejeitar/ignorar valores não autorizados. Reverter qualquer dado de teste somente pelo fluxo autorizado do staging.
- [ ] Tentar promover-se/alterar seu papel em `campaign_members`; deve ser negado.
- [ ] Tentar adicionar outro usuário ou remover/promover membros sem autorização; deve ser negado.

## Conta C — usuário externo

- [ ] Consultar a campanha A por ID conhecido; não deve revelar dados privados.
- [ ] Consultar membros da campanha A; não deve revelar vínculos/roles privados.
- [ ] Consultar personagens e `sheet` da campanha A; não deve retornar dados.
- [ ] Tentar UPDATE em personagem A por ID conhecido; deve afetar zero linhas ou retornar negação.
- [ ] Tentar executar ações de mestre e `create_campaign`/`join_campaign` sem sessão; ações que exigem autenticação devem falhar. Para `join_campaign`, observar que ingresso requer sessão válida.
- [ ] Confirmar que a campanha própria de C, se houver, continua acessível somente conforme suas permissões.

## Sessões concorrentes e fechamento

- [ ] Em duas sessões de B no staging, alterar campos diferentes da mesma ficha e salvar em ordem inversa; observar se o segundo salvamento sobrescreve a primeira mudança.
- [ ] Verificar se há aviso de conflito e se a alteração local pode ser recuperada após erro. O código atual não aparenta usar `updated_at` como condição de versão.

## Evidência a registrar

Para cada teste, anotar data, staging/projeto (sem URL com credenciais), conta/papel, operação, status HTTP/SQL, quantidade de linhas afetadas e resultado esperado/obtido. Não registrar tokens, senhas, códigos de convite ou conteúdo real de fichas. Interromper e notificar o responsável se surgir acesso não autorizado; não explorar além da confirmação mínima.
