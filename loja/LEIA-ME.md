# Garimpo na Microsoft Store

A Store é gratuita para quem publica e para quem baixa. A Microsoft confere e assina o pacote, então o Windows não mostra o aviso de programa desconhecido, e as atualizações chegam sozinhas.

## Só o dono da conta pode fazer

1. **Criar a conta de desenvolvedor** em <https://storedeveloper.microsoft.com>, como pessoa física. É de graça e pede um documento e uma selfie.
2. No **Partner Center**, criar um aplicativo novo (*MSIX or PWA app*) e **reservar o nome** Garimpo.
3. Abrir *Product management > Product identity* e copiar três valores, que são públicos, para `loja/identidade.json`:

| No Partner Center | Em `identidade.json` |
| --- | --- |
| Package/Identity/Name | `name` |
| Package/Identity/Publisher (começa com `CN=`) | `publisher` |
| Package/Properties/PublisherDisplayName | `publisherDisplayName` |

Enquanto isso não é feito, o arquivo tem uma identidade de teste: o pacote funciona nos testes, mas a Store não o aceita.

## A cada versão

1. *Actions > Pacote da Store > Run workflow*. Ele compila, empacota, instala e abre o Garimpo em um Windows de teste, e passa o Microsoft Defender. O `.msix` fica em *Artifacts*.
2. No Partner Center, *Start submission*, enviar o `.msix` e preencher com os [textos](textos.md) e as imagens de `capturas/` (os preços nelas são de exemplo).
3. A Microsoft responde em alguns dias úteis.

## Arquivos

- `AppxManifest.xml`: o que o Windows precisa saber do programa.
- `empacotar.ps1`: monta o pacote. `testar.ps1`: instala, abre e confere (só em uma máquina de teste).
- `capturas/`: as telas para a página da Store, 2732 × 1536.
- `Assets/`: os ícones, feitos a partir de `src-tauri/icons/icon.png`.
