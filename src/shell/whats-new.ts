// What each version brings, told once when it first starts and again from About. Newest first.
// A version with nothing to tell has no entry.

export interface Text { en: string; pt: string }
export interface ReleaseNotes {
  version: string;
  kind: "features" | "fixes";
  title: Text;
  intro?: Text;
  sections: { heading?: Text; items: Text[] }[];
}

export const RELEASES_URL = "https://github.com/eddieksh/Garimpo/releases";

export const RELEASE_NOTES: ReleaseNotes[] = [
  {
    version: "0.9.8",
    kind: "fixes",
    title: { en: "Unidentified uniques, priced as such", pt: "Únicos não identificados com o preço certo" },
    sections: [
      {
        items: [
          { en: "An unidentified unique no longer shows the price of what it may be: it says so, with the lowest price asked for one that is unidentified too.", pt: "Um único não identificado não mostra mais o preço do que ele pode ser: aparece como não identificado, com o menor preço pedido por outro também sem identificar." },
        ],
      },
    ],
  },
  {
    version: "0.9.7",
    kind: "features",
    title: { en: "See what went, and craft it", pt: "Veja o que saiu, e crafte igual" },
    sections: [
      {
        items: [
          { en: "In demand: “What went” shows the last items that left the market, with their base, modifiers, tiers and price.", pt: "Procurados: “O que saiu” mostra os últimos itens que deixaram a venda, com base, modificadores, tiers e preço." },
          { en: "Modifiers are named only once there is enough to tell.", pt: "Os modificadores só são apontados quando há dados suficientes." },
        ],
      },
    ],
  },
  {
    version: "0.9.6",
    kind: "features",
    title: { en: "What to craft to sell", pt: "O que craftar para vender" },
    sections: [
      {
        items: [
          { en: "In demand, a new page: which rare items leave the market fastest, and with which modifiers. Turn it on there and leave Garimpo open.", pt: "Procurados, uma página nova: que itens raros saem mais rápido da venda, e com quais modificadores. Ligue lá e deixe o Garimpo aberto." },
        ],
      },
    ],
  },
  {
    version: "0.9.5",
    kind: "features",
    title: { en: "It tells you when a recipe is worth it", pt: "Ele avisa quando uma receita vale a pena" },
    sections: [
      {
        items: [
          { en: "Craft profit: tick the alert, and Garimpo tells over the game when a recipe becomes worth checking.", pt: "Lucro de craft: marque o aviso, e o Garimpo avisa sobre o jogo quando uma receita passar a valer a pena conferir." },
          { en: "“Check” says when the trade site has no price near the real one.", pt: "“Conferir” diz quando o site de trocas não tem preço perto do real." },
        ],
      },
    ],
  },
  {
    version: "0.9.4",
    kind: "features",
    title: { en: "Live profit over the game", pt: "Lucro ao vivo sobre o jogo" },
    sections: [
      {
        items: [
          { en: "Game data of 1.0.1: new bases, idols, essences and modifiers.", pt: "Dados do jogo da 1.0.1: bases, ídolos, essências e modificadores novos." },
          { en: "Prices come from pathofexile2.com, and trips use your login there.", pt: "Os preços vêm do pathofexile2.com, e as viagens usam o seu login de lá." },
          { en: "The login on the Path of Exile site is saved again.", pt: "O login no site do Path of Exile volta a ser salvo." },
          { en: "The golden icon of the floating bar opens a panel with the recipe, its prices, its profit and what to type.", pt: "O ícone dourado da barra flutuante abre um quadro com a receita, os preços, o lucro e o que digitar." },
          { en: "The averages come by themselves; with the currency exchange open, a tap on Alt puts the real price in it.", pt: "As médias chegam sozinhas; com a troca de moedas aberta, um toque no Alt põe o preço real." },
        ],
      },
    ],
  },
  {
    version: "0.9.1",
    kind: "features",
    title: { en: "The price straight from the game", pt: "O preço direto do jogo" },
    sections: [
      {
        items: [
          { en: "With the currency exchange open, press Alt + B: Garimpo reads the Market Ratio and says whether the craft pays.", pt: "Com a troca de moedas aberta, aperte Alt + B: o Garimpo lê o Market Ratio e diz se o craft dá lucro." },
          { en: "“Pays” is only said of prices read in the game; averages say “Check in the game”.", pt: "“Dá lucro” só aparece com preços lidos no jogo; as médias dizem “Confira no jogo”." },
          { en: "The whole numbers to type, to buy and to sell.", pt: "As quantidades inteiras para digitar, na compra e na venda." },
        ],
      },
    ],
  },
  {
    version: "0.9.0",
    kind: "features",
    title: { en: "Craft profit as it is in the game", pt: "Lucro de craft como é no jogo" },
    sections: [
      {
        items: [
          { en: "Each recipe is checked in chaos, divines and Exalted Orbs, which have different prices in the game.", pt: "Cada receita é conferida em chaos, divine e exalted, que têm preços diferentes no jogo." },
          { en: "Check: live prices from the trade site, again each minute, with whether the margin went up or down.", pt: "Conferir: preço ao vivo do site de trocas, de novo a cada minuto, mostrando se a margem subiu ou caiu." },
          { en: "The gold the exchange takes, and a place to type the prices you see in the game.", pt: "O ouro cobrado na troca, e um lugar para digitar os preços que você vê no jogo." },
          { en: "New recipes: Origin Core and the essences.", pt: "Receitas novas: Origin Core e as essências." },
        ],
      },
    ],
  },
  {
    version: "0.8.1",
    kind: "fixes",
    title: { en: "Better choices with real prices", pt: "Escolhas melhores com os preços reais" },
    sections: [
      {
        items: [
          { en: "Craft profit puts first the recipes that are much traded, and Home shows the best three.", pt: "Lucro de craft põe no topo as receitas com bastante negociação, e o Início mostra as três melhores." },
          { en: "Rising and Falling leave out materials that are hardly traded.", pt: "Subindo e Caindo deixam de fora materiais que quase ninguém negocia." },
          { en: "The deal hunter offers first the dear uniques with many on sale.", pt: "O Caçador sugere primeiro os únicos caros com muitos à venda." },
          { en: "Numbers are written as in your language.", pt: "Números no formato brasileiro: 1.234,5." },
        ],
      },
    ],
  },
  {
    version: "0.8.0",
    kind: "features",
    title: { en: "What pays now", pt: "O que dá lucro agora" },
    sections: [
      {
        items: [
          { en: "Craft profit opens on the recipes that pay at today's prices: emotions, runes, shards and splinters whose result is certain, with cost, profit, trend and how much is traded.", pt: "Lucro de craft abre com as receitas que dão lucro nos preços de hoje: emoções, runas, shards e splinters de resultado garantido, com custo, lucro, tendência e movimento." },
          { en: "Follow one with a click: its sale price goes with the market.", pt: "Acompanhe uma com um clique: o preço de venda segue o mercado." },
          { en: "Wide pages fit in a narrow window.", pt: "As páginas largas cabem em uma janela estreita." },
        ],
      },
    ],
  },
  {
    version: "0.7.0",
    kind: "features",
    title: { en: "Garimpo, on its own feet", pt: "O Garimpo com as próprias pernas" },
    sections: [
      {
        items: [
          { en: "A large part of Garimpo is written anew: the reading of items, the map check, instilling, the languages and the updates of the game's data.", pt: "Boa parte do Garimpo foi reescrita: a leitura dos itens, a verificação de mapas, o instilling, os idiomas e a atualização dos dados do jogo." },
          { en: "Your settings, saved searches and login came along. There is nothing to set again.", pt: "Suas configurações, buscas salvas e o login vieram junto. Não precisa configurar nada de novo." },
          { en: "The game's data now comes from Garimpo's own page.", pt: "Os dados do jogo agora vêm da página do próprio Garimpo." },
          { en: "Portuguese and English only. The game has to be in English.", pt: "Só em português e inglês. O jogo precisa estar em inglês." },
        ],
      },
    ],
  },
  {
    version: "0.6.0",
    kind: "features",
    title: { en: "Price alerts, map session and stash search", pt: "Alerta de preço, sessão de mapas e busca do baú" },
    sections: [
      {
        items: [
          { en: "Price alert: click the bell of an item in Market and choose a price. Garimpo tells you once, over the game, when the market gets there, even with the hunter off.", pt: "Alerta de preço: clique no sino de um item no Mercado e escolha o valor. O Garimpo avisa uma vez, por cima do jogo, quando o mercado chega lá, mesmo com o Caçador desligado." },
          { en: "New Maps page: maps finished, maps an hour, average time and deaths of your session, read from the game's own log.", pt: "Página nova, Mapas: mapas feitos, mapas por hora, tempo médio e mortes da sua sessão, lidos do log do próprio jogo." },
          { en: "Waystone search for the stash: made from the modifiers you marked, ready to paste. Only the waystones your build can run stay lit.", pt: "Busca de waystones para o baú: feita com os modificadores que você marcou, pronta para colar. Só ficam acesas as que sua build consegue fazer." },
          { en: "Price check: the note to sell at the lowest or the typical price, copied with one click. An item already priced says how it compares with the offers.", pt: "Verificação de preço: a nota para vender pelo menor preço ou pelo típico, copiada com um clique. Um item que já tem preço mostra como ele está perto das ofertas." },
        ],
      },
    ],
  },
  {
    version: "0.5.5",
    kind: "fixes",
    title: { en: "Updates from Garimpo's new page", pt: "Atualizações pela página nova do Garimpo" },
    sections: [
      {
        items: [
          { en: "Update app looks at the new address of the project, and says when no version is published yet.", pt: "\"Atualizar app\" procura no endereço novo do projeto e avisa quando ainda não há versão publicada." },
          { en: "The installer is built on Windows with Microsoft's own tools and scanned by Microsoft Defender before it is published.", pt: "O instalador é gerado no Windows com as ferramentas da Microsoft e passa pelo Microsoft Defender antes de ser publicado." },
        ],
      },
    ],
  },
  {
    version: "0.5.4",
    kind: "features",
    title: { en: "A price check that is right, and easy to read", pt: "Verificação de preço correta e fácil de ler" },
    sections: [
      {
        items: [
          { en: "Redone on the model of Exiled Exchange 2: the item, one list of what it has, then the offers.", pt: "Refeita no modelo do Exiled Exchange 2: o item, uma lista só com o que ele tem e, embaixo, as ofertas." },
          { en: "Only what makes the price is searched, from 90 % of its value: defences or DPS, life, resistances, movement speed, then the best modifiers, up to four in all. Nothing is counted twice.", pt: "A busca usa só o que faz o preço, a partir de 90% do valor: defesas ou DPS, vida, resistências, velocidade de movimento e depois os melhores modificadores, até quatro no total. Nada é contado duas vezes." },
          { en: "The cheapest price and the typical one, in large, above the list of offers.", pt: "O menor preço e o preço típico, em destaque, acima da lista de ofertas." },
          { en: "Two tabs: a similar item, or only the base for crafting.", pt: "Duas abas: item parecido, ou só a base para craft." },
          { en: "Few offers? One click accepts lower values and searches again.", pt: "Poucas ofertas? Um clique aceita valores menores e busca de novo." },
          { en: "Your saved price check settings go once to 90 %, 20 offers and no score colours. Options → Price check changes them back.", pt: "Suas opções salvas passam uma vez para 90%, 20 ofertas e sem as cores de nota. Em Opções → Verificação de preço você muda de volta." },
        ],
      },
    ],
  },
  {
    version: "0.5.3",
    kind: "features",
    title: { en: "Exact values on the ground, that stay when you move", pt: "Valor exato no chão, que continua quando você anda" },
    sections: [
      {
        items: [
          { en: "The value of an item on the ground shows in Exalted and Chaos Orbs, without rounding; from two Divine Orbs up, in Divine Orbs.", pt: "O valor do item no chão aparece em Exalted e Chaos Orbs, sem arredondar; a partir de dois Divine Orbs, em Divine Orbs." },
          { en: "Moving or clicking no longer cancels the search: the values go on for 10 seconds in a list at the right of the screen.", pt: "Andar ou clicar não cancela mais a busca: os valores continuam por 10 segundos em uma lista à direita da tela." },
          { en: "The hunter watches again: Path of Exile 2's live search moved to pathofexile2.com. Log in there once, from the Hunter page.", pt: "O Caçador volta a vigiar: a busca ao vivo do Path of Exile 2 mudou para pathofexile2.com. Entre lá uma vez, pela página do Caçador." },
          { en: "When others want the same item, the alert comes back and a second press of the key confirms the travel.", pt: "Quando outros querem o mesmo item, o alerta volta e um segundo toque na tecla confirma a viagem." },
          { en: "The hunter says whether it is watching and, when it isn't, what is missing, with the login right there.", pt: "O Caçador diz se está vigiando e, quando não está, o que falta, com o login ali mesmo." },
          { en: "Alt alone is enough, held or tapped; the values no longer go when you let go.", pt: "Basta o Alt sozinho, segurando ou com um toque; os valores não somem mais quando você solta." },
        ],
      },
    ],
  },
  {
    version: "0.5.2",
    kind: "features",
    title: { en: "Garimpo, minimised on the right of the game", pt: "O Garimpo minimizado do lado direito do jogo" },
    sections: [
      {
        items: [
          { en: "A thin bar floats on the right edge of the game: one click opens the hunter, the market, craft profit and the other views.", pt: "Uma barra fina flutua na borda direita do jogo: um clique abre o caçador, o mercado, o lucro de craft e as outras telas." },
          { en: "Rest the mouse on it to see the names, or to fold it down to the logo. Drag the logo to move the bar up or down.", pt: "Pare o mouse em cima para ver os nomes ou para recolher a barra até sobrar só o logo. Arraste o logo para subir ou descer." },
          { en: "Minimising the window puts it away in the bar; the logo brings it back where it was. You can turn the bar off in Options → Language and window.", pt: "Minimizar a janela guarda o Garimpo na barra; o logo traz a janela de volta como estava. Dá para desligar em Opções → Idioma e janela." },
        ],
      },
    ],
  },
  {
    version: "0.5.1",
    kind: "features",
    title: { en: "An update button in the menu", pt: "Botão de atualizar no menu" },
    sections: [
      {
        items: [
          { en: "Update app, at the bottom of the menu, looks for a new version at any time. When there is one, the same button installs it and restarts; your settings stay.", pt: "\"Atualizar app\", no fim do menu, procura uma versão nova a qualquer hora. Quando existe uma, o mesmo botão instala e reinicia, e suas configurações continuam." },
        ],
      },
    ],
  },
  {
    version: "0.5.0",
    kind: "features",
    title: { en: "The value of the items on the ground, and a fuller price check", pt: "O valor dos itens no chão e uma verificação de preço mais completa" },
    sections: [
      {
        items: [
          { en: "Press Alt, the game's own key that shows the items' names: each one with a market price gets the currency's icon and its value beside it. The screen is read once per press; you can turn this off in Options → Experimental.", pt: "Aperte Alt, a própria tecla do jogo que mostra os nomes dos itens: cada um que tem preço de mercado ganha ao lado o ícone da moeda e o valor. A tela é lida uma vez por aperto; dá para desligar em Opções → Experimental." },
          { en: "It knows currency, uniques, even unidentified, and exceptional bases, and searches the lowest price asked on the trade site. Rare and magic items have no market price.", pt: "Reconhece moedas, únicos, até não identificados, e bases excepcionais, e busca o menor preço pedido no site de trocas. Itens raros e mágicos não têm preço de mercado." },
          { en: "Price check (Alt + F): the market price of a unique with its last 7 days, the choice of which unique an unidentified item is, and filters for sale type, listing age, quality, rune sockets and free prefixes or suffixes.", pt: "Verificação de preço (Alt + F): preço de mercado do único com os últimos 7 dias, escolha de qual único um item não identificado é, e filtros de tipo de venda, data do anúncio, qualidade, encaixes de runa e prefixos ou sufixos livres." },
          { en: "Several listings of one seller at the same price show as one line, and a warning shows when most prices look like bait.", pt: "Vários anúncios do mesmo vendedor pelo mesmo preço viram uma linha só, e um aviso aparece quando a maioria dos preços parece isca." },
          { en: "Log in on the official site from the options: the POESESSID no longer has to be copied by hand.", pt: "Entre pelo site oficial nas opções: não é mais preciso copiar o POESESSID à mão." },
        ],
      },
    ],
  },
  {
    version: "0.4.0",
    kind: "features",
    title: { en: "Garimpo: new name, new look, updates by itself", pt: "Garimpo: nome novo, cara nova e atualização pelo próprio app" },
    sections: [
      {
        items: [
          { en: "Every view is in the menu on the left, and Home shows the league's market at a glance: Divine price, what rises and falls, the items you follow.", pt: "Todas as telas ficam no menu à esquerda, e o Início resume o mercado da liga: preço do Divine, o que sobe e o que cai, e os itens que você acompanha." },
          { en: "Follow an item with its star in the market: Garimpo shows how its price moved since.", pt: "Acompanhe um item pela estrela no mercado: o Garimpo mostra quanto o preço mudou desde então." },
          { en: "New versions show at the top of the window: one click installs them, and your settings stay.", pt: "Versões novas aparecem no topo da janela: um clique instala, e suas configurações continuam." },
          { en: "The donation button and codes of the original project are gone.", pt: "O botão e os códigos de doação do projeto original foram removidos." },
        ],
      },
    ],
  },
];

/** "0.5.3-beta.1" → 5003: a beta counts as its version. */
function rank(version: string): number {
  const [major = 0, minor = 0, patch = 0] = version.split("-")[0]!.split(".").map(Number);
  return (major * 1000 + minor) * 1000 + patch || 0;
}

/** The last ones, up to the version running. */
export const recentNotes = (running: string, count = 10, notes = RELEASE_NOTES) => notes.filter((n) => rank(n.version) <= rank(running)).slice(0, count);

/** Those of the versions installed since the one last seen; none seen yet, only the running one's. */
export const unseenNotes = (seen: string, running: string, notes = RELEASE_NOTES) =>
  notes.filter((n) => rank(n.version) <= rank(running) && (seen ? rank(n.version) > rank(seen) : rank(n.version) === rank(running)));
