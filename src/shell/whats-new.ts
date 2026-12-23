// "What's new": shown once in the main window, the first time an updated version starts.
// Garimpo's own versions; those of LazyPoe2 before it are in CHANGELOG.md.
// Add an entry for each release (newest first); a release without one shows nothing.

export interface Text {
  en: string;
  pt?: string;
  fr?: string;
  es?: string;
}

export interface ReleaseNotes {
  /** "0.3.6": betas of that version show it too. */
  version: string;
  /** New features, or only bug fixes. */
  kind: "features" | "fixes";
  title: Text;
  intro?: Text;
  sections: { heading?: Text; items: Text[] }[];
}

export const RELEASE_NOTES: ReleaseNotes[] = [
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

/** "0.3.6-beta.1" → [0, 3, 6]. */
function numbers(version: string): number[] {
  return version.split("-")[0].split(".").map((n) => Number(n) || 0);
}

function compare(a: string, b: string): number {
  const x = numbers(a);
  const y = numbers(b);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] ?? 0) - (y[i] ?? 0);
    if (d) return d;
  }
  return 0;
}

/** Every release's notes on GitHub, for the older ones. */
export const RELEASES_URL = "https://github.com/eddieksh/Garimpo/releases";

/** The last `count` releases up to the running one, newest first. */
export function recentNotes(current: string, count = 10, notes = RELEASE_NOTES): ReleaseNotes[] {
  return notes.filter((n) => compare(n.version, current) <= 0).slice(0, count);
}

/** The notes of the releases after `lastSeen`, up to `current`, newest first. */
export function unseenNotes(lastSeen: string, current: string, notes = RELEASE_NOTES): ReleaseNotes[] {
  return notes.filter((n) => compare(n.version, current) <= 0 && (!lastSeen || compare(n.version, lastSeen) > 0));
}
