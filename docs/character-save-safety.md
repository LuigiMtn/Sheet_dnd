# Proteção contra perda de dados no salvamento

## Auditoria inicial

Antes desta alteração, `saveCharacter` em `src/App.tsx` encontrava a ficha do jogador, lia o `sheet` remoto, mesclava os campos conhecidos para preservar propriedades desconhecidas e então atualizava o JSONB inteiro. A escrita não condicionava o UPDATE à versão lida. `updated_at` era preenchido com horário do navegador, mas não era comparado. Assim, duas sessões podiam ler a mesma versão e a última gravação substituir a primeira sem aviso.

O documento local `docs/supabase-security-audit.md` registra que políticas, grants, RPCs e triggers remotos não foram inspecionados; nenhum resultado remoto é presumido aqui.

## Fluxo implementado

- A ficha continua usando o botão global **Salvar ficha**. Não há autosave.
- Antes da edição, o app registra um fingerprint local do conjunto de estados persistidos/editáveis: identificação, classes/subclasses e níveis, XP, atributos, perícias, testes de resistência, PV, Dados de Vida, CA, magias, escolhas e recursos, espaços de magia e inventário/moedas.
- O fingerprint inclui os estados de todas as abas, não apenas a aba aberta. Se diferir do snapshot capturado após carregar a ficha, a interface mostra **Alterações não salvas**.
- O navegador pede confirmação ao recarregar/fechar a página enquanto o rascunho estiver diferente. Sair da conta e sair da campanha também pedem confirmação; cancelar mantém a ficha aberta e seus valores locais.
- Cliques repetidos no botão de salvar são bloqueados enquanto uma gravação está em andamento. Os campos da ficha, incluindo magias e espaços, ficam desabilitados durante a gravação.
- Em UPDATE, o app compara primeiro a versão e os dados carregados com a leitura atual; em seguida faz um único UPDATE filtrado pelo ID e pelo `updated_at` originalmente carregado. O filtro de versão e a escrita são parte da mesma operação PostgreSQL/PostgREST, portanto o compare-and-swap é atômico para escritores que avançam esse marcador.
- O marcador enviado avança em relação à versão persistida carregada. O cliente não compara o timestamp com o relógio para decidir se a versão está atual; ele usa igualdade exata com o token lido do servidor.
- Se a versão não estiver disponível, a leitura detectar mudança, ou o UPDATE retornar zero linhas, a ficha entra em conflito: não grava sobre a nova versão, mantém todo o rascunho local e oferece **Manter alterações locais** ou **Recarregar versão remota**. Recarregar exige confirmação explícita.
- INSERT e UPDATE solicitam uma linha retornada pelo Supabase. Sem confirmação da linha, o app não mostra sucesso. Se a resposta falhar após a operação, o app tenta reler e compara o conteúdo salvo com o conteúdo pretendido; se a verificação também falhar, mantém o rascunho e informa que o resultado não pôde ser confirmado, sem repetir a gravação automaticamente.
- Falhas não são registradas no console com objetos de erro do Supabase. Mensagens ao usuário não incluem tokens ou dados da ficha.
- Ao salvar, a mesclagem ainda parte do `sheet` remoto e conserva propriedades desconhecidas e dados legados, incluindo magias. Não foi feita migração de formato.

## Alterações pendentes e navegação

O indicador é baseado no fingerprint serializado dos estados locais, e não em sinalizadores isolados de cada formulário. Isso cobre campos controlados, mudanças feitas por botões (gastos/recuperações) e componentes das quatro abas. Trocar de aba não descarta nem bloqueia o rascunho.

`beforeunload` é registrado somente enquanto existe diferença do snapshot. Os navegadores controlam o texto do aviso. Navegação interna e logout usam uma confirmação simples já compatível com o estilo do app; não há salvamento automático ao sair.

## Falhas e conflitos

- Erro de validação, leitura ou escrita mantém o estado React local; o estado não é reinicializado no catch.
- Conflito explícito mantém os campos preenchidos. O botão de recarga remota só substitui o rascunho após o usuário confirmar.
- Resultado ambíguo é relido quando há conexão. Somente conteúdo remoto igual ao payload pretendido é tratado como gravação confirmada. Se não for possível verificar, não há mensagem de sucesso nem retry automático.
- O escopo de logout protegido é o botão de logout desta aplicação. Um encerramento de sessão externo, por exemplo em outra aba, não pode ser cancelado por este fluxo; o navegador só oferece proteção garantida para saída/reload da página.

## Garantia e dependência do banco

O UPDATE condicional é atômico: uma gravação concorrente feita pela aplicação e que altere `updated_at` faz o filtro da outra sessão deixar de corresponder, resultando em conflito. O código desta aplicação avança o marcador em cada UPDATE.

Ainda não se confirmou se há trigger ou outros escritores que alterem `characters` sem avançar `updated_at`. Uma integração externa que deixe esse valor intacto não é detectável pelo compare-and-swap atual. Também não foi possível validar RLS nem privilégios de `UPDATE ... RETURNING`. Portanto, a proteção entre as sessões desta aplicação é efetiva sob o contrato de que cada escritor atualiza o marcador; a garantia global e independente do cliente requer endpoint transacional no servidor e política/grants revisados. A proposta não foi executada; veja `docs/character-save-concurrency-proposal.sql`.

## Testes

Testes locais cobrem o avanço do token de revisão e a detecção de mudança profunda no snapshot. Build e suíte local verificam compilação e regressões dos módulos existentes. Não foi possível testar autenticação, rede, RLS, UPDATE concorrente ou persistência remota sem staging autorizado.

Checklist manual: `docs/character-save-manual-checklist.md`.
