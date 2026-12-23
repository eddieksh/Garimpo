# Publicar uma versão

O Garimpo instalado procura, uma vez por dia e no botão "Atualizar app", o arquivo
`https://github.com/eddieksh/Garimpo/releases/latest/download/latest.json`.
O app não faz login no GitHub: esse endereço só abre com o repositório **público**.

## Preparar

1. Aumente o número em `package.json`, `src-tauri/Cargo.toml` e `src-tauri/tauri.conf.json`.
2. Escreva as novidades em `RELEASE-NOTES.md`, `CHANGELOG.md` e `src/shell/whats-new.ts`.
3. *Actions > Gerar instalador > Run workflow*: compila em um Windows e passa o antivírus. O arquivo fica na página da execução, em *Artifacts*.
4. Assine o instalador com a chave de atualização (`npx tauri signer sign -f <chave> -p "" <instalador>`). A chave **nunca** entra no repositório; sem ela, as cópias instaladas não aceitam mais atualizações.
5. Coloque o instalador em `instalador/Garimpo.zip` e a assinatura (`.sig`) ao lado dele.

## Publicar

*Actions > Publicar versão > Run workflow*. Confere a assinatura, passa o antivírus de novo e cria o release. Não precisa de nenhum segredo no GitHub.
