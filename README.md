# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.

## Magias da ficha

A seleção do jogador é salva em `characters.sheet.spells`, sem migração de banco. Magias Open5e guardam `id`, `origin`, `documentKey`, `key`, `name`, `level` e metadados opcionais de escola e fonte. Descrições da API são exibidas como texto e não são persistidas. Registros manuais já salvos são mantidos e podem ser removidos da ficha.

Os outros campos da ficha ficam em `characters.sheet`: `race` (chave de espécie), `classId` (chave de classe), `xp`, `hp.current`, `hp.max` e `attributes` (`strength`, `dexterity`, `constitution`, `intelligence`, `wisdom`, `charisma`). O salvamento mescla esses dados à versão atual do JSON e mantém magias e demais propriedades existentes.

A busca usa Open5e API V2 e permite apenas o documento `srd-2014`. Fontes: [documentação da API Open5e](https://open5e.com/api-docs/) e [SRD 5.1 sob licença CC BY 4.0](https://dnd.wizards.com/resources/systems-reference-document). Magias de outras fontes não são incluídas na busca.

Os filtros de classe usam as chaves consultadas em `/v2/classes/?document__key=srd-2014`: `srd_bard`, `srd_cleric`, `srd_druid`, `srd_paladin`, `srd_ranger`, `srd_sorcerer`, `srd_warlock` e `srd_wizard`. Círculo e nome são filtros opcionais da consulta; a API recebe apenas os parâmetros selecionados.

Raças/espécies usam as 13 entradas retornadas por `/v2/species/?document__key=srd-2014`, cada uma identificada por sua chave Open5e; classes usam as 12 classes base (`is_subclass=false`) do mesmo documento. Os rótulos da ficha são apresentados em pt-BR.

As alterações nas magias são salvas junto com nome, classe e nível pelo botão **Salvar ficha**. Não é necessário criar ou alterar tabelas SQL.

## Subclasses e habilidades de classe

O seletor consulta `/v2/classes/` com `is_subclass=true`, `subclass_of` e o documento `srd-2014`. Cada resultado só é aceito quando sua chave de documento e sua classe de origem correspondem ao filtro. O nível para escolher subclasse é obtido das características estruturadas da classe (`feature_type` e `gained_at`); opções ainda bloqueadas não podem ser escolhidas. Se classe ou nível forem alterados e a subclasse registrada ficar incompatível, a ficha mantém o registro, mostra um aviso e exige uma escolha compatível ou a limpeza explícita do campo antes de salvar.

`characters.sheet.subclass` armazena somente `{ key, name, source, parentClassKey }`. `characters.sheet.classFeatureChoices` associa a chave estável `classe:característica` a `{ selection }`. Descrições e níveis continuam vindo da API e não são copiados para o JSONB. A seção lista somente características `CLASS_LEVEL_FEATURE` com `gained_at.level` até o nível atual; descrições podem ser abertas sob demanda. Escolhas são anotadas como texto livre sem aplicar efeitos automáticos.

No catálogo consultado, as 12 classes base do SRD 2014 têm características com níveis estruturados. A API oferece atualmente uma subclasse aberta para cada classe: Berserker (Bárbaro), Lore (Bardo), Life Domain (Clérigo), Land (Druida), Champion (Guerreiro), Open Hand (Monge), Devotion (Paladino), Hunter (Patrulheiro), Thief (Ladino), Draconic Bloodline (Feiticeiro), Fiend (Bruxo) e Evocation (Mago). Outras subclasses de livros suplementares não entram no catálogo SRD 2014; registros antigos ou inseridos fora do catálogo são preservados, mas não recebem habilidades automáticas. O conteúdo continua identificado como SRD 2014 e não combina com SRD 5.2/2024.

O catálogo local `src/data/subclasses_5e_2014_phb_xanathar.json` é a fonte principal das opções PHB/XGE (71 registros em 12 classes), com IDs estáveis, origem e níveis mínimos. O seletor filtra localmente e não depende da API. `src/lib/subclassCatalog.ts` valida os registros e mapeia os IDs Open5e SRD já salvos para IDs locais quando a correspondência é inequívoca. As habilidades disponíveis da classe principal e as habilidades Open5e correspondentes continuam sendo exibidas; subclasses sem características cadastradas mostram um aviso sem remover as habilidades de classe.
