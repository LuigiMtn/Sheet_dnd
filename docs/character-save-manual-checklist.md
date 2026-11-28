# Checklist manual — proteção do salvamento

Executar em staging com contas/personagens fictícios; não usar fichas reais para os testes de conflito.

- [ ] Alterar um atributo, confirmar **Alterações não salvas**, salvar e verificar o valor após reabrir.
- [ ] Alterar o inventário e salvar; confirmar que moedas, itens e campos legados continuam presentes.
- [ ] Alterar dados em uma aba, trocar para outra antes de salvar e confirmar que o indicador permanece.
- [ ] Com mudanças pendentes, recarregar: o navegador deve pedir confirmação; cancelar mantém o rascunho.
- [ ] Com mudanças pendentes, clicar **Sair**: cancelar mantém sessão e formulário.
- [ ] Simular falha de rede durante leitura/salvamento; verificar que não aparece sucesso sem confirmação e os campos locais permanecem.
- [ ] Abrir a mesma ficha em duas sessões, alterar campos diferentes e salvar A.
- [ ] Tentar salvar B com versão antiga; B deve exibir conflito sem substituir os dados de A.
- [ ] Em B, escolher **Manter alterações locais** e confirmar que os valores locais continuam na tela.
- [ ] Em B, escolher **Recarregar versão remota**, confirmar o diálogo e verificar que a nova versão é carregada.
- [ ] Confirmar persistência de magias, ficha legada com `sheet = {}` ou sem campos recentes, e propriedades JSON desconhecidas.
- [ ] Verificar que duplo clique não dispara duas gravações e que a interface mostra sucesso somente após confirmação do servidor.
