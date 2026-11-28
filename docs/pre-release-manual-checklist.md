# Checklist manual pré-lançamento

**Estado:** nenhum item foi executado nesta auditoria. Marque uma caixa somente depois de testar no ambiente indicado e anotar navegador/dispositivo, conta/role, resultado, data e evidência. Use duas contas de teste para validar isolamento; não use personagens de jogadores reais em testes destrutivos.

## Preparação e ambiente

- [ ] Confirmar que a URL de staging/produção corresponde ao `base` `/Sheet_dnd/` e que todos os assets carregam sem 404.
- [ ] Confirmar configuração do projeto Supabase de staging; não copiar valores secretos para evidências.
- [ ] Confirmar RLS e RPCs `create_campaign`/`join_campaign` com responsável pelo banco.
- [ ] Abrir Console e Network e registrar erros durante todos os fluxos abaixo.

## Autenticação e isolamento

- [ ] Criar conta de teste com e-mail válido e verificar o fluxo de confirmação, se habilitado.
- [ ] Tentar cadastro com campos inválidos e conferir mensagem sem deixar estado inconsistente.
- [ ] Entrar com credenciais válidas.
- [ ] Entrar com senha inválida e conferir erro sem expor informações sensíveis.
- [ ] Recarregar a página autenticada e confirmar restauração da sessão.
- [ ] Sair e confirmar retorno à tela de autenticação.
- [ ] Tentar acessar campanha/personagem de outra conta pelo fluxo normal e confirmar bloqueio.
- [ ] Repetir teste com uma conta jogadora e outra conta mestre.

## Campanhas e painel do mestre

- [ ] Criar campanha como mestre e confirmar que aparece na lista após atualizar.
- [ ] Criar campanha com nome vazio/limite inválido e verificar validação.
- [ ] Entrar em campanha com código válido.
- [ ] Tentar código inválido e verificar mensagem.
- [ ] Confirmar que jogador não vê campanhas em que não participa.
- [ ] Confirmar que mestre vê personagens de sua campanha.
- [ ] Confirmar que a tabela do mestre mostra nome, classe e nível, sem expor `sheet`.
- [ ] Confirmar estado vazio quando a campanha não tem personagens.
- [ ] Alternar campanhas e retornar sem mostrar a ficha da campanha anterior.

## Criar, carregar e salvar personagem

- [ ] Criar uma ficha preenchendo nome, raça, classe, nível, XP e PV.
- [ ] Tentar salvar sem nome, raça ou classe e confirmar validação.
- [ ] Salvar atributos e confirmar valor 10 inicial em nova ficha.
- [ ] Alterar os seis atributos e verificar modificadores para valores pares, ímpares e baixos.
- [ ] Salvar e recarregar para confirmar os seis atributos e PV persistidos.
- [ ] Configurar PV atual acima do máximo e confirmar aviso e bloqueio de salvamento sem apagar o valor digitado.
- [ ] Abrir personagem legado sem `sheet` ou com `sheet = {}` e conferir valores padrão e preservação dos campos existentes.
- [ ] Editar personagem existente e confirmar que UPDATE não muda `user_id` nem `campaign_id`.
- [ ] Forçar falha de salvamento em staging e confirmar mensagem; conferir se estado local continua visível para nova tentativa.
- [ ] Salvar alterações feitas em cada aba usando o botão global.
- [ ] Alterar dado e sair sem salvar para confirmar/registrar o comportamento de perda de estado.

## Classes, XP, subclasse e proficiência

- [ ] Criar personagem de classe única e confirmar apenas uma linha de classe.
- [ ] Adicionar segunda classe válida e confirmar ícone, seletor, subclasse e nível independentes.
- [ ] Tentar adicionar uma classe duplicada.
- [ ] Tentar ingresso em multiclasse sem atributo mínimo e confirmar bloqueio.
- [ ] Confirmar que ordem permanece e primeira classe é identificada como inicial.
- [ ] Remover classe adicional e confirmar diálogo e preservação intencional dos estados antigos.
- [ ] Confirmar soma de níveis e limite máximo 20.
- [ ] Confirmar bloqueios de XP em 0/299/300/6.499/6.500/355.000 XP.
- [ ] Reduzir XP abaixo do nível atual e confirmar aviso sem remoção de classes/subclasses.
- [ ] Confirmar bônus de proficiência nos níveis totais 1, 5, 9, 13 e 17.
- [ ] Selecionar subclasses em cada linha e conferir os níveis mínimos exigidos.
- [ ] Reduzir nível abaixo do mínimo de subclasse salva e confirmar aviso/preservação.
- [ ] Trocar classe inicial/adicional e confirmar a confirmação explícita para descartar subclasse.
- [ ] Salvar e recarregar multiclasse com subclasses e escolhas de ingresso.

## CA, Percepção, Dados de Vida e habilidades

- [ ] Testar CA sem armadura com Destreza positiva, zero e negativa.
- [ ] Equipar/desequipar armadura e escudo e conferir atualização de CA.
- [ ] Testar item mágico de CA sintonizado e não sintonizado.
- [ ] Testar Bárbaro e Monge sem armadura; comparar o resultado exibido com regra de 2014 e registrar discrepância atual.
- [ ] Testar Percepção Passiva sem proficiência, com proficiência e com Expertise.
- [ ] Alterar ajuste manual e outros bônus de Percepção e confirmar total sem duplicar proficiência.
- [ ] Gastar, esgotar e repor Dados de Vida de personagens de classes diferentes.
- [ ] Subir nível e conferir novo dado concedido sem restaurar os já gastos.
- [ ] Fazer descanso curto e confirmar que Dados de Vida não são restaurados.
- [ ] Fazer descanso longo escolhendo dados e conferir limite de metade do nível total.
- [ ] Selecionar feature e confirmar que habilidades de nível superior não aparecem como adquiridas.
- [ ] Abrir detalhes de habilidade de classe e de subclasse e seguir referência externa.
- [ ] Registrar escolha de feature e confirmar após salvar/recarregar.
- [ ] Usar/Repor recurso limitado e confirmar compartilhamento quando duas cartas têm o mesmo `resourceId`.
- [ ] Fazer descanso curto/longo e conferir recursos com recuperação correspondente.

## Magias e espaços

- [ ] Buscar magias por cada classe conjuradora, nível e nome; confirmar que o resultado usa catálogo local SRD 2014.
- [ ] Buscar com nome vazio, mudar filtros durante a busca e verificar que páginas não se misturam.
- [ ] Carregar página seguinte e verificar ausência de duplicatas e fim via ausência do botão.
- [ ] Pesquisar algo sem resultado e conferir estado vazio; simular erro local/asset e conferir mensagem.
- [ ] Adicionar magia e confirmar que fica marcada como adicionada sem duplicação.
- [ ] Remover magia, salvar e recarregar.
- [ ] Expandir detalhes e verificar dados disponíveis (tempo, alcance, componentes, duração, descrição e fonte).
- [ ] Conferir classificação de dano em magia sem dano, um tipo e mais de um tipo.
- [ ] Verificar que magias legadas ainda carregam e registros não gerenciados não somem ao salvar.
- [ ] Confirmar progressão de espaços para Clérigo 1/3, Paladino 1/3, Mago 5, Bruxo 3, Eldritch Knight 3, Arcane Trickster 3 e Rogue/Thief 3.
- [ ] Gastar e repor espaço individualmente; salvar/recarregar o contador.
- [ ] Fazer descanso curto e confirmar recuperação apenas de Pact Magic e recursos short-rest.
- [ ] Fazer descanso longo e confirmar recuperação de slots normais e Pact Magic.
- [ ] Conferir CD/ataque para Mago e Clérigo multiclassados com atributos diferentes.
- [ ] Conferir que classe sem conjuração reconhecida não exibe CD/ataque.

## Inventário, itens mágicos e moedas

- [ ] Buscar equipamento no catálogo e adicionar uma instância.
- [ ] Adicionar equipamento personalizado, editar, duplicar e remover.
- [ ] Equipar/desequipar arma, armadura e escudo e confirmar estado imediato.
- [ ] Confirmar exclusividade de armadura equipada por slot e que escudo continua equipável junto.
- [ ] Sintonizar item no card, exceder limite e confirmar aviso.
- [ ] Gastar/repor cargas; verificar limites e persistência.
- [ ] Testar item mágico com equipamento base e confirmar estatísticas/peso herdados.
- [ ] Testar nome `Potion of Healing` e registrar se a duplicidade de catálogo aparece.
- [ ] Alterar quantidade, localização, recipiente e filtros; confirmar listagem correta.
- [ ] Remover recipiente com itens dentro e confirmar itens mantidos/desvinculados.
- [ ] Conferir peso parcial para item sem peso e capacidade com size/Powerful Build/ajuste.
- [ ] Alterar moedas de cada denominação, converter para PO e verificar peso.
- [ ] Salvar e recarregar inventário completo, incluindo moeda, equipamento, attunement e cargas.

## Abas, responsividade e acessibilidade

- [ ] Alternar as quatro abas com mouse sem perder estados locais antes de salvar.
- [ ] Navegar pelas abas com teclado e conferir foco/estado acessível.
- [ ] Testar resolução desktop (>= 1200 px), tablet (~768 px) e celular (~375 px).
- [ ] Verificar rolagem horizontal em ficha, cartas, filtros e modal de inventário.
- [ ] Abrir/fechar modal por botão, backdrop e teclado sem submeter formulário involuntariamente.
- [ ] Confirmar botões de todos os cards utilizáveis por teclado e leitores de tela com rótulos compreensíveis.
- [ ] Confirmar que nomes longos, descrições extensas e listas vazias não cortam conteúdo.
- [ ] Repetir fluxos principais em pelo menos Chrome e um segundo navegador suportado.

## Publicação e dependências

- [ ] Confirmar que ambiente de deploy define somente URL/chave publishable correta para o projeto Supabase de produção.
- [ ] Confirmar que nenhum `service_role`/segredo foi incluído no bundle ou repositório.
- [ ] Revisar policies RLS e funções RPC com responsável do banco.
- [ ] Confirmar escopo de licenças/atribuições dos conteúdos e distribuição planejada.
- [ ] Inspecionar carregamento inicial e tempo de resposta em rede móvel por causa do bundle grande.
- [ ] Repetir build/lint/testes no CI e resolver as quatro assertions incompatíveis antes de considerar o CI verde.
