# Caçador de ofertas, Mercado e Lucro de craft

Aprovado pelo usuário em 2026-12-22: base LazyPoe2, teleporte com uma tecla (F6).

## Intenção
Ganhar moeda no PoE2: comprar barato (item valioso anunciado por engano) e escolher crafts que dão lucro.

## Objetivos
- **Caçador**: busca ao vivo do site de trade para os itens escolhidos; alerta com som quando uma oferta de compra instantânea está X% (padrão 50%) abaixo do mercado; F6 envia **uma** viagem ao hideout; Esc dispensa.
- **Mercado**: preço, 7 dias, volume ou nº de anúncios de únicos, moedas e materiais; filtros de alta e queda.
- **Lucro de craft**: materiais + base, venda estimada, lucro e margem; guarda o menor preço e o preço típico a cada atualização pedida.
- Interface em português.

## Não objetivos e antiobjetivos
- Nunca viajar, comprar ou digitar sem uma tecla do usuário (regra de macros da GGG: manual, uma função, uma ação).
- Não simular navegador nem contornar bloqueios do site; em 401/403 parar e avisar.
- Não atualizar pelo canal do projeto original: isso trocaria esta versão pela oficial.

## Restrições
- GPL-3.0; créditos do autor original mantidos.
- Busca ao vivo exige POESESSID (já cifrado pelo app com DPAPI) e usa endpoints não documentados: aviso na tela, desligada por padrão.
- Até 10 vigias ligadas; caça só com o jogo aberto.

## Abordagens
1. **Partir do LazyPoe2 (escolhida)**: reaproveita overlay, login, limites de requisição, craft e testes.
2. Refazer do zero: meses de trabalho repetido, sem ganho.
3. Site: sem overlay, sem tecla global e sem acesso à API de trade (CORS).

## Decisões do construtor
- Rust mantém as conexões, a fila de alertas e o ticket da viagem; TypeScript avalia preço.
- Preço de referência por **nome + base** (a base "Runemastered" vale outra coisa).
- O alerta visível não é trocado por outro: os demais esperam. F6 ignora os primeiros 300 ms de um alerta, para não viajar à oferta errada.
- Únicos com menos de 5 anúncios são marcados como preço pouco confiável.
- App instalado ao lado do original: `LazyPoe2 Cacador`, `com.lazypoe2.cacador`.
