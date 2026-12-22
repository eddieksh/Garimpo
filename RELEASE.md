# Publicar uma versão

O Garimpo instalado procura, uma vez por dia, o arquivo
`https://github.com/eddieksh/lazypoe2-cacador/releases/latest/download/latest.json`.
O app não faz login no GitHub: esse endereço só abre se o repositório for **público**.

## Uma vez só

1. Guarde o arquivo da chave (`garimpo-chave-de-atualizacao.key`) em lugar seguro e **nunca** o coloque no repositório. Sem ela, as cópias instaladas não aceitam mais atualizações.
2. No GitHub: *Settings > Secrets and variables > Actions > New repository secret*. Nome `TAURI_SIGNING_PRIVATE_KEY`, valor: o texto inteiro do arquivo.

## A cada versão

1. Aumente o número em `package.json`, `src-tauri/Cargo.toml` e `src-tauri/tauri.conf.json`.
2. Escreva as novidades em `RELEASE-NOTES.md`, `CHANGELOG.md` e `src/whats-new.ts`.
3. No GitHub: *Actions > Publicar versão > Run workflow*. Ele testa, compila, assina, confere a assinatura e cria o release.

Compilar sem publicar: `npm run tauri build` (sem a chave, o instalador funciona, mas não serve como atualização).
