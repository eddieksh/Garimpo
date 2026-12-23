<p align="center"><img src="src-tauri/icons/128x128.png" width="96" alt="Ícone do Garimpo"></p>

<h1 align="center">Garimpo</h1>

<p align="center"><b>Overlay para Path of Exile 2: caça itens valiosos anunciados barato, acompanha o mercado e calcula o lucro dos seus crafts.</b></p>

![Tela inicial do Garimpo: preço do Divine, itens subindo e caindo, caçador de ofertas e itens acompanhados](docs/garimpo-inicio.png)

Telas geradas pela interface real com um backend simulado e preços do poe.ninja.

## O que ele faz

- **Caçador**: buscas ao vivo no site de trocas pelos itens que você escolher. Quando um é anunciado muito abaixo do preço (50% por padrão), um alerta aparece por cima do jogo. **F6** pede uma viagem ao hideout do vendedor; **Escape** dispensa. A compra é sempre feita por você.
- **Mercado**: preços de únicos, moedas e materiais com a variação de 7 dias. A estrela acompanha um item e mostra quanto o preço mudou desde então. O sino cria um alerta: aviso por cima do jogo quando o preço chega no valor escolhido.
- **Mapas**: mapas feitos, mapas por hora, tempo médio e mortes da sessão, lidos do log do jogo; e uma busca pronta para colar no baú, que deixa acesas só as waystones que sua build consegue fazer.
- **Valor no chão** (**Alt**, a tecla do jogo que mostra os nomes): ícone da moeda e valor ao lado de moedas, únicos e bases excepcionais, com o menor preço de compra imediata do site de trocas. Lê a tela uma vez por aperto, como pedem as regras da GGG; o jogo precisa estar em inglês, e itens raros e mágicos não têm preço de mercado.
- **Lucro de craft**: custo da base e dos materiais, preço de venda, lucro e margem, com histórico.
- **Item** (**Alt + V**): tiers dos modificadores, o que cada moeda ainda pode adicionar, pontuação do item e regras por build.
- **Preço** (**Alt + F**): busca editável no site de trocas, dentro do overlay, com o preço de mercado e a tendência dos únicos, filtros de data do anúncio, qualidade, encaixes e afixos livres, aviso de preços que parecem isca e a nota de venda pronta para copiar.
- Craft avançado simulado, verificação de mapas, riqueza, bloco de notas e notas na tela.

![Mercado, com um item acompanhado](docs/garimpo-mercado.png)

![Mapas: a sessão e a busca do baú](docs/garimpo-mapas.png)

## Instalar e atualizar

Baixe o instalador na página de [versões](../../releases/latest) e abra. Não precisa de administrador. O instalador não tem assinatura paga da Microsoft, então o Windows pode mostrar "O Windows protegeu o computador": **Mais informações > Executar assim mesmo**.

Depois disso, use **Atualizar app**, no fim do menu, para procurar e instalar uma versão nova. O app também procura sozinho uma vez por dia e avisa no topo da janela. Cada atualização só é aceita se tiver a assinatura da chave do Garimpo. Dá para desligar a verificação em *Opções > Sobre*.

Com o jogo aberto, o Garimpo fica minimizado em uma barra fina na borda direita: um clique em um ícone abre aquela tela, e o logo abre ou guarda a janela. Arraste o logo para subir ou descer a barra. Para recolher ou desligar: *Opções > Idioma e janela*.

## Regras do jogo e privacidade

- Não lê nem altera a memória do jogo, não injeta nada e não mexe na rede do jogo.
- Usa a área de transferência, o arquivo Client.txt (só leitura), captura da janela quando você pede, e serviços públicos: site oficial de trocas, poe.ninja e GitHub.
- O login do site de trocas (POESESSID) é opcional: você entra pelo site oficial, em uma janela própria, ou cola o valor. Ele fica criptografado pelo Windows neste computador e só é enviado aos sites oficiais do Path of Exile (pathofexile2.com e www.pathofexile.com).
- O site de trocas não tem acesso oficial para programas: o caçador e a viagem usam endereços não documentados, com o seu login, por sua conta e risco. Os comandos de chat (`/hideout`, `/played`) são desligados por padrão e vão além da regra de uma ação por tecla.

This product isn't affiliated with or endorsed by Grinding Gear Games in any way.

## Compilar

Precisa de [Node.js](https://nodejs.org/) e [Rust](https://rustup.rs/).

```
npm install
npm run tauri dev      # desenvolvimento
npm test               # testes
npm run tauri build    # instalador
```

Para publicar uma versão, veja [RELEASE.md](RELEASE.md).

## Licença e créditos

[GPL-3.0](LICENSE). O Garimpo é baseado no [LazyPoe2](https://github.com/andyanthoine/LazyPoe2), de Andy Anthoine e colaboradores; o histórico das versões dele está no [CHANGELOG](CHANGELOG.md).

Dados dos modificadores: [RePoE PoE2](https://repoe-fork.github.io/poe2/) e [poe2db](https://poe2db.tw/). Textos em francês, a ideia do overlay de preços e as ideias dos filtros da verificação de preço: [Exiled Exchange 2](https://github.com/Kvan7/Exiled-Exchange-2) ([licença](docs/EE2-LICENSE.txt)). Preços: [poe.ninja](https://poe.ninja/). A leitura da aba de moedas vem do [Exiled-Exchange-2-stashvalue](https://github.com/greesyB/Exiled-Exchange-2-stashvalue) ([detalhes](src/wealth/README.md)). Ícones [Lucide](https://lucide.dev) (ISC, com partes do Feather em MIT, ver [licença](public/lucide-LICENSE.txt)). Fonte dos títulos: Bricolage Grotesque ([OFL](public/bricolage-OFL.txt)).
