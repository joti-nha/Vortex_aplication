/* =====================================================================
   VORTEX | mapas-prontos.js
   Os mapas prontos da página Novo mapa. Só é baixado quando alguém abre a aba
   Mapas. Como se escreve um andar está explicado em mapas-prancheta.js.
   Cada mapa: { id, name, env: ambiente, tag: ambiente mais preciso, use: tipos de cena,
   state: estado ('' se não se aplica), dark: escuridão, back: fundo, foes: quem combina
   com o lugar, about, floors: [[nome, desenho, nível]] }
   ===================================================================== */
(function () {
  'use strict';

  const { plan, MAPS } = window.VORTEX_MAPAS_PRONTOS;

  MAPS.push(
    {
      id: 'beco', name: 'Beco dos Neons', env: 'Cidade', use: 'Emboscada, perseguição', dark: 0.82, foes: ['Saqueador de Ferro-Velho', 'Drone de Segurança'],
      about: 'Um beco apertado entre dois bares, com escada de incêndio, caçambas e placas acesas.',
      floors: [['Rua', () => {
        const p = plan(24, 18, 'b');
        p.fill('c', 0, 13, 24, 2).fill('a', 9, 0, 6, 13).room('iC', 0, 0, 9, 13).room('hB', 15, 0, 9, 13).fill('I', 9, 1, 4, 1).fill('I', 14, 1, 1, 1);
        p.fill('o', 11, 5, 2, 1).fill('o', 12, 6, 1, 1).fill('o', 10, 10, 1, 1).fill('t', 13, 4, 1, 1);
        p.door('porta 8 6 | automatica 4 12 | janela 1 12 w2 | janela 6 12 w2 | porta 15 5 | automatica 19 12 | janela 16 12 w2 | janela 21 12 w2 | escada-mao 14 8 up');
        p.put('bebidas 1 1 w5 | balcao 1 3 w6 | banqueta 1 4 | banqueta 3 4 | banqueta 5 4 t1 | jukebox 7 1 | mesa-redonda 2 7 | cadeira 1 7.5 r3 t1 | cadeira 4 7.5 r1 t1 | mesa-redonda 5 9 | cadeira 4 9.5 r3 t1 | cadeira 7 9.5 r1 t1 | televisao 1 9 r3 | planta 1 11 | planta 7 11');
        p.put('sinuca 17 2 | tela 17 1 w3 t1 | tapete 17 6 w3 h2 t3 | sofa 22 6 w3 r1 t4 | mesa 20 6.5 w1 t3 | poltrona 17 5 t4 | bebidas 16 9 w3 r3 | balcao 17 9 w3 r1 t1 | banqueta 18 9 t3 | banqueta 18 11 t3 | jukebox 22 1 | planta 22 11 | holoprojetor 20 9 t1');
        p.put('neon 9 3 r3 | neon 14 10 r1 t4 | cacamba 9 7.5 r3 | cacamba 14 5.5 r1 t1 | lixeira 9 10 | lixeira 14 4 t1 | caixa 13 11 | caixa 14 12 | caixa 13 12 t1 | bueiro 11 8 | barril-chamas 11 2 | cabos 10 4 | barril 9 2 t1 | pneus 10 2 | moto 9 11 t1');
        p.put('neon 5 13 | neon 20 13 t1 | venda 0 13 | venda 23 13 t2 | poste 8 13 r2 | poste 16 13 r2 t1 | hidrante 11 14 | lixeira 14 13 t2 | cone 6 16 | cone 7 15 | carro 1 15 r1 t1 | carro 17 15 r3 t4 | bueiro 12 16 | banco 21 14 r2');
        p.light('4.5 3 5 quente .7 | 4.5 9 5 quente .7 | 18.5 3 5 rosa .7 | 19 9 5 roxa .7');
        return p.entry('13 0 Fundo do beco | 0 16 Rua, lado esquerdo | 23 17 Rua, lado direito');
      }]]
    },
    {
      id: 'bar', name: 'Bar Último Turno', env: 'Cidade', use: 'Conversa, combate', dark: 0.6, foes: ['Saqueador de Ferro-Velho'],
      about: 'Balcão comprido, salão com mesa de sinuca, cozinha e quartos para alugar em cima.',
      floors: [['Salão', () => {
        const p = plan(20, 15, 'c');
        p.fill('b', 0, 14, 20, 1).room('iC', 0, 0, 20, 13).room('dC', 12, 0, 8, 6).room('aC', 0, 0, 6, 5);
        p.door('porta 12 3 | porta 18 5 | porta 5 2 | automatica 8 12 w2 | janela 2 12 w3 | janela 13 12 w3 | janela 0 7 w3 | escada 17 9 up');
        p.put('fogao 14 1 | fogao 15 1 | pia 16 1 | geladeira 18 1 | geladeira 17 1 | mesa 14 3 w3 t2 | caixa 13 1 | caixa 1 1 | caixa 2 1 t1 | barril 4 1 | barril 4 3 t1 | caixa-metal 1 3 t2 | barril 1 2 t3');
        p.put('bebidas 13 6 w4 | balcao 12 8 w5 | banqueta 12 9 | banqueta 13.5 9 | banqueta 15 9 | sinuca 7 2 | jukebox 10.5 1 | televisao 7 1 w2 | mesa-redonda 9 6 | cadeira 8 6.5 r3 t1 | cadeira 11 6.5 r1 t1 | mesa-redonda 3 6 | cadeira 2 6.5 r3 t1 | cadeira 5 6.5 r1 t1 | cadeira 3.5 5 t1');
        p.put('mesa-redonda 4 9 | cadeira 3 9.5 r3 t1 | cadeira 6 9.5 r1 t1 | cadeira 4.5 11 r2 t1 | mesa-redonda 11 10.2 w1.5 h1.5 | sofa 1 9 w3 r3 t1 | planta 1 5 | planta 16 11 | tapete 7.5 9 w3 h3 | neon 10 13 | poste 1 13 r2 | lixeira 18 13 | banco 4 13 r2 | moto 14 13 r1 t0');
        p.light('9 3 5 quente .7 | 4 8 5 quente .75 | 11 8 5 quente .7 | 15.5 3 4 fria .75 | 3 2.5 3 quente .5');
        return p.entry('9 14 Porta da frente | 19 14 Esquina');
      }], ['Quartos', () => {
        const p = plan(20, 15);
        p.room('iC', 0, 0, 20, 13).room('iC', 0, 0, 7, 5).room('iC', 6, 0, 7, 5).room('iC', 12, 0, 8, 5).room('iC', 0, 8, 8, 5).room('dC', 7, 8, 8, 5);
        p.door('porta 3 4 | porta 9 4 | porta 15 4 | porta 5 8 | porta 10 8 | janela 2 0 w2 | janela 8 0 w2 | janela 14 0 w2 | janela 2 12 w2 | janela 0 6 | escada 17 9 down');
        p.put('cama 1 1 w1.5 h2 | guarda-roupa 4 1 | mala 5 3 | cama 7 1 w1.5 h2 t1 | guarda-roupa 10 1 | cadeira 11 3 r1 | cama 16 1 t3 | guarda-roupa 13 1 | mesa 13 3 w1 | televisao 18 1 r1 | tapete 14 2 w2 h2 t3');
        p.put('tapete 3 5.5 w12 h2 t0 | planta 1 7 | planta 18 5 | mesa-computador 2 9 | cadeira 2.5 10 r2 t3 | cofre 1 11 | estante 5 9 w2 | arquivo 6 11 r1 | poltrona 4 11 r2 t1 | pia 8 9 | pia 9 9 | lavatorio 13 9 | biombo 10 10.5 w3 t0 | caixa 13 11');
        p.light('3.5 2.5 4 quente .6 | 9.5 2.5 4 quente .6 | 16 2.5 4 quente .6 | 5 6.5 4 quente .5 | 13 6.5 4 quente .5 | 4 10.5 4 quente .65 | 10.5 10.5 4 fria .6');
        return p;
      }]]
    },
    {
      id: 'saguao', name: 'Saguão Corporativo', env: 'Cidade', use: 'Infiltração, combate', dark: 0.35, foes: ['Drone de Segurança', 'Mecha de Contenção'],
      about: 'Recepção de uma megacorporação: catracas, elevadores, sala de vigilância e mezanino de vidro.',
      floors: [['Térreo', () => {
        const p = plan(30, 24, 'c');
        p.room('dA', 0, 0, 30, 22).fill('G', 9, 21, 4, 1).fill('G', 17, 21, 4, 1).room('fA', 0, 11, 8, 11).room('hG', 21, 11, 9, 11).fill('A', 21, 21, 9, 1).fill('A', 29, 11, 1, 11);
        p.fill('H', 1, 7, 9, 1).fill('H', 20, 7, 9, 1).fill('G', 10, 7, 1, 1).fill('G', 12, 7, 1, 1).fill('G', 14, 7, 2, 1).fill('G', 17, 7, 1, 1).fill('G', 19, 7, 1, 1).fill('h', 14, 11, 2, 10);
        p.door('automatica 14 21 w2 open | porta 7 15 locked | automatica 21 16 | elevador 8 1 | elevador 14 1 open | elevador 20 1 | escada 26 2 up | janela 2 21 w3 | janela 24 21 w3 | porta 0 4');
        p.put('catraca 11 7 | catraca 13 7 | catraca 16 7 | catraca 18 7 | balcao 11 10 w3 t2 | balcao 16 10 w3 t2 | mesa-computador 11 9 t2 | mesa-computador 17 9 t2 | cadeira 12 8 t3 | cadeira 17 8 t3 | holoprojetor 14 13 | tela 11 1 w2 | tela 17 1 w2 | planta 1 1 | planta 28 8 | planta 1 8 | planta 24 1 | planta 6 1 | venda 3 1 t1 | bebedouro 4 1');
        p.put('tapete 9 15 w4 h3 t1 | sofa 9 14 w4 | sofa 9 18 w4 r2 | mesa 10 16 w2 t3 | planta 8 12 | planta 8 20 | planta 20 20 | planta 20 12 | tapete 17 15 w3 h3 t1 | poltrona 17 15 r3 | poltrona 19 15 r1 | poltrona 17 17 r3 | poltrona 19 17 r1 | arquivo 2 5 | sofa 1 3 w2 r3 t3');
        p.put('console 1 12 w5 | cadeira 2 13 r2 t3 | cadeira 4 13 r2 t3 | rack 6 12 | rack 1 20 w2 r2 | arquivo 5 20 r2 | cofre 6 20 r2 | mesa 3 17 w2 t3 | cadeira 3.5 18 r2 t3 | caixa-metal 1 17 | caixa-metal 1 18 t1 | tela 1 15 w2 r3 t2');
        p.put('mesa-reuniao 23 15 w5 h2 | cadeira 24 14 t3 | cadeira 26 14 t3 | cadeira 24 17 r2 t3 | cadeira 26 17 r2 t3 | cadeira 22 15.5 r3 t3 | tela 23 12 w4 | planta 28 20 | planta 22 20 | arquivo 28 12 | bebedouro 22 12');
        p.light('9 4 6 fria .8 | 15 4.5 6 fria .8 | 22 4 6 fria .8 | 11 12 5 fria .7 | 18.5 12.5 5 fria .7 | 14.8 18.5 6 fria .75 | 4 14 5 ciano .5 | 4 18.5 4 fria .6 | 25.5 16 6 fria .75 | 3 4 5 fria .7');
        p.put('poste 6 22 r2 t1 | poste 23 22 r2 t1 | lixeira 12 22 | lixeira 17 22 | banco 2 22 | banco 26 22');
        return p.entry('14 23 Entrada principal | 1 4 Porta de serviço');
      }], ['Mezanino', () => {
        const p = plan(30, 24);
        p.room('hA', 0, 0, 30, 22).fill('G', 8, 8, 14, 14).fill('.', 9, 9, 12, 12).fill('A', 9, 21, 12, 1).room('iG', 0, 8, 6, 7).room('iG', 0, 14, 6, 8).room('iG', 24, 8, 6, 7).room('iG', 24, 14, 6, 8);
        p.fill('A', 0, 8, 1, 14).fill('A', 29, 8, 1, 14).fill('A', 0, 21, 6, 1).fill('A', 24, 21, 6, 1);
        p.door('automatica 5 11 | automatica 5 17 | automatica 24 11 | automatica 24 17 locked | elevador 8 1 | elevador 14 1 | elevador 20 1 | escada 26 2 down | janela 2 21 w2 | janela 26 21 w2 | janela 0 3 w2');
        p.put('mesa-computador 1.5 9.5 t3 | cadeira 2 10.5 r2 t3 | estante 1 13 w3 r2 | planta 4 9 | mesa-computador 1.5 15.5 t3 | cadeira 2 16.5 r2 t3 | sofa 1 19 w3 r2 t3 | planta 4 20 | mesa-computador 26 9.5 t3 | cadeira 26.5 10.5 r2 t3 | arquivo 28 13 r2 | arquivo 27 13 r2 | planta 25 9');
        p.put('mesa 26 16 w2 t1 | cadeira 26.5 17 r2 t1 | cofre 28 15 | tapete 25 17 w3 h3 t0 | estante 25 20 w3 r2 | sofa 1 2 w4 | mesa 2 4 w2 t3 | poltrona 1 5 r3 | poltrona 5 5 r1 | venda 11 1 t1 | bebedouro 12 1 | planta 24 1 | planta 7 7 | planta 22 7 | terminal 18 1 | terminal 17 1 | tapete 10 4 w10 h2.6 t1');
        p.light('4 4 6 fria .7 | 11 4.5 6 fria .75 | 19 4.5 6 fria .75 | 27 5 5 fria .7 | 3 11.5 4 quente .7 | 3 17.5 4 quente .7 | 27 11.5 4 quente .7 | 27 17.5 4 quente .7 | 7 12 4 fria .5 | 23 12 4 fria .5 | 7 18 4 fria .5 | 23 18 4 fria .5');
        return p;
      }]]
    },
    {
      id: 'mercado', name: 'Mercado Noturno', env: 'Cidade', use: 'Perseguição, conversa', dark: 0.78, foes: ['Saqueador de Ferro-Velho', 'Drone de Segurança'],
      about: 'Bancas coladas umas nas outras, corredores apertados, quatro lojas no fundo e um gerador que acende tudo.',
      floors: [['Praça', () => {
        const p = plan(40, 30, 'c');
        p.fill('b', 0, 27, 40, 3).room('iC', 0, 0, 11, 6).room('dE', 10, 0, 11, 6).room('hB', 20, 0, 11, 6).room('eA', 30, 0, 10, 6).fill('a', 17, 12, 6, 6);
        p.fill('o', 3, 11, 2, 1).fill('o', 28, 17, 3, 1).fill('o', 29, 16, 1, 1).fill('t', 38, 22, 2, 2).fill('t', 0, 17, 1, 2);
        p.door('porta 8 5 | janela 2 5 w4 | porta 18 5 | janela 12 5 w4 | automatica 27 5 w2 | janela 22 5 w3 | automatica 37 5 | janela 32 5 w3');
        p.put('estante 1 1 w4 t1 | estante 6 1 w2 | cofre 9 1 | balcao 2 3 w5 | cadeira 4 2 t2 | caixa-metal 1 2 | mala 1 4 | cronos 8 3 | arma 9 3 | fogao 11 1 | fogao 12 1 | pia 13 1 | mesa 14 1 w2 t2 | geladeira 18 1 | geladeira 19 1 | balcao 12 3 w5 | banqueta 12 4 | banqueta 14 4 | banqueta 16 4');
        p.put('terminal 21 1 | terminal 22 1 t1 | terminal 23 1 t2 | jukebox 24 1 | sinuca 25 2 | terminal 29 1 t1 | terminal 29 2 r1 t2 | banqueta 21 2 t3 | banqueta 22 2 t3 | banqueta 23 2 t3 | remedios 31 1 | remedios 32 1 | remedios 33 1 | gondola 34 1 w4 | balcao 32 3 w4 t2 | cadeira 34 2 t3 | planta 38 1');
        p.put('banca 1 8 w4 | banca 6 8 t2 | banca 10 8 t3 | barraca-comida 14 8 | barraca-comida 24 8 t1 | banca 27 8 w4 t4 | banca 32 8 t1 | banca 36 8');
        p.put('banca 0 12 r2 t1 | banca 4 12 w4 r2 t4 | banca 9 12 r2 | banca 13 12 r2 t2 | banca 1 14 t3 | banca 5 14 t0 | banca 9 14 w4 t1 | banca 14 14 w2 t4 | banca 24 12 r2 t3 | banca 28 12 w4 r2 t1 | banca 33 12 r2 | banca 37 12 r2 t2 | banca 24 14 w4 | banca 29 14 t2 | banca 33 14 t4 | banca 37 14 t1');
        p.put('banca 2 18 w4 r2 t2 | banca 7 18 r2 t1 | banca 11 18 r2 t3 | barraca-comida 15 18 r2 t2 | banca 1 20 t4 | banca 5 20 w4 | banca 10 20 t2 | banca 14 20 t1 | barraca-comida 23 18 r2 | banca 26 18 r2 t4 | banca 30 18 w4 r2 | banca 35 18 r2 t2 | banca 23 20 t2 | banca 27 20 w4 t3 | banca 32 20 t1 | banca 36 20');
        p.put('banca 1 24 r2 | banca 5 24 r2 t3 | banca 9 24 w4 r2 t1 | banca 14 24 r2 t4 | banca 24 24 r2 t1 | banca 28 24 r2 t2 | banca 32 24 w4 r2 | mesa-redonda 19 23 w1.5 h1.5 | mesa-redonda 21 20 w1.5 h1.5 t1 | banqueta 18 23 t1 | banqueta 20.7 23.5 t1 | banqueta 20 20 t1 | banqueta 22 21.7 t1');
        p.put('gerador 19 14 t2 | combustivel 17 16 | painel-eletrico 21 14 | cabos 17 13 w2 | cabos 21 16 w2 | cabos 22 11 r1 w3 | cabos 17 18 r1 w3 | barricada 17 12 t1 | barricada 21 12 | barricada 21 17 t1 | cone 20 17 | cone 18 11 | holofote 20 13 r2 | caixa 5 11 | caixa 9 9 t1 | caixa 13 10 | barril 17 9 t1 | barril 18 8 | caixa-metal 22 9 | caixa 31 9 | caixa 35 8 t1');
        p.put('tapete 20 9 w2 h1.4 t2 | tapete 8 16.4 w2 h1.4 t1 | tapete 31 22 w2 h1.4 t3 | mala 20 9 t1 | bau 21 9.2 | mochila 8 16.6 t1 | lixeira 5 16 | lixeira 36 16 t1 | lixeira 18 20 t2 | moto 0 9 t1 | moto 39 18 t2 | caixa 6 18 | caixa 13 25 | barril 17 25 t2 | caixa 27 25 t1 | pilha-caixas 36 24 | corpo 3 22 r1 x | bueiro 20 26 | banqueta 14 10 t1 | banqueta 16 10 t1 | banqueta 24 10.4 | banqueta 26 10');
        p.put('neon 3 6 t1 | neon 15 6 | neon 24 6 t4 | neon 34 6 t2 | venda 0 6 | venda 11 6 t1 | venda 20 6 t2 | venda 39 6 | hidrante 30 6 | poste 1 26 r2 | poste 12 26 r2 t1 | poste 26 26 r2 | poste 38 26 r2 t1 | faixa-pista 1 28 w16 h1 | faixa-pista 23 28 w16 h1 | faixa-pedestres 18 27 w4 h3 | moto 9 27 r1 | moto 13 27.4 r1 t3 | van 30 27 r1 t2 | carro 2 28 r3 t1');
        p.light('5.5 3 4 quente .7 | 15.5 2.5 4 quente .75 | 25.5 2.5 4 rosa .75 | 34.5 2.5 4 verde .7 | 4 10.8 3.5 quente .55 | 12 10.8 3.5 rosa .5 | 27 10.8 3.5 ciano .5 | 35 10.8 3.5 quente .55 | 4 16.8 3.5 ciano .5 | 12 16.8 3.5 quente .55 | 28 16.8 3.5 rosa .5 | 35 16.8 3.5 quente .5 | 5 22.8 3.5 quente .5 | 13 22.8 3.5 ciano .5 | 26 22.8 3.5 quente .55 | 34 22.8 3.5 rosa .5 | 20 15 5 fogo .7');
        return p.entry('0 7 Viela do fundo | 0 28 Rua, lado esquerdo | 39 28 Rua, lado direito | 39 11 Viela lateral');
      }]]
    },
    {
      id: 'estacao', name: 'Estação de Metrô Abandonada', env: 'Cidade', use: 'Infiltração, chefe', state: 'Abandonado', dark: 0.86, foes: ['Mutante Radioativo', 'Saqueador de Ferro-Velho'],
      about: 'Duas plataformas, trilhos rebaixados e um trem parado de portas abertas. A bilheteria fica no andar de cima.',
      floors: [['Plataformas', () => {
        const p = plan(60, 24, 'F');
        p.fill('A', 0, 0, 60, 1).fill('d', 1, 1, 58, 5).fill('c', 1, 6, 58, 1).fill('k', 0, 7, 60, 7).fill('c', 1, 14, 58, 1).fill('d', 1, 15, 58, 4).fill('A', 0, 19, 60, 1).fill('A', 0, 1, 1, 6).fill('A', 59, 1, 1, 6).fill('A', 0, 14, 1, 6).fill('A', 59, 14, 1, 6);
        p.room('aA', 3, 19, 14, 5).room('aA', 24, 19, 10, 5).room('dA', 42, 19, 12, 5);
        p.put('trilhos 0 8 w20 | trilhos 20 8 w20 | trilhos 40 8 w20 | trilhos 0 11.5 w20 | trilhos 20 11.5 w20 | trilhos 40 11.5 w20');
        [5, 21, 37].forEach((x) => { p.room('fB', x, 7, 15, 4); p.door('automatica ' + (x + 2) + ' 7 w2 open | automatica ' + (x + 10) + ' 7 w2 ' + (x === 21 ? 'broken' : 'open') + ' | janela ' + (x + 5) + ' 7 w4 | janela ' + (x + 1) + ' 10 w4 | janela ' + (x + 6) + ' 10 w3' + (x === 21 ? ' broken' : '') + ' | janela ' + (x + 10) + ' 10 w4 | porta ' + (x + 14) + ' 8 ' + (x === 37 ? 'locked' : 'open') + (x > 5 ? ' | porta ' + x + ' 8 open' : '')); });
        p.fill('g', 20, 8, 1, 2).fill('g', 36, 8, 1, 2);
        p.put('sofa 6 9 w3 r2 t2 | sofa 11 9 w3 r2 t2 | sofa 15 9 w3 r2 t2 | sofa 10 8 w2 t2 | sofa 23 9 w3 r2 t2 | sofa 28 9 w2 r2 t2 | sofa 31 9 w3 r2 t2 | sofa 26 8 w3 t2 | sofa 39 9 w3 r2 t2 | sofa 44 9 w3 r2 t2 | sofa 42 8 w3 t2 | console 50 8 r1 w2 | poltrona 49 9 r3 t3 | mala 13 8 | mochila 27 9 | corpo 33 8 r1 t1 | sangue 32 9 | emergencia 21.9 8 | cabos 29 8.4 | emergencia 38 8');
        p.patch('o', 26, 12.5, 7, 1.3, 2, 'k').patch('o', 55, 10, 3, 2, 5, 'k').patch('t', 50, 17, 7, 4, 3, 'dck').patch('t', 3, 3, 2, 2, 1, 'dc').patch('t', 38, 14, 3, 1.6, 4, 'dck');
        p.rep(9, 6, 0, 'pilar 5 4').rep(7, 6, 0, 'pilar 5 16').rep(10, 6, 0, 'faixa-perigo 1 6 w4').rep(7, 6, 0, 'faixa-perigo 1 14 w5');
        p.door('escada 13 1 up | escada 43 1 up | escada 13 16 up | porta 7 19 | porta 29 19 locked | porta 45 19 broken');
        p.put('banco 8 1 | banco 18 1 | banco 24 1 | banco 36 1 | banco 48 1 | venda 11 1 | venda 28 1 t1 | venda 29 1 t2 | venda 41 1 | lixeira 21 1 | lixeira 39 1 t1 | lixeira 51 1 t2 | tela 31 1 w4 x | tela 53 1 w4 x | neon 33 5 x | bueiro 26 3 | caixa 56 4 | caixa 57 5 t1 | barricada 54 4 t1 | barricada 53 5 | cone 40 5 | cone 25 5 | corpo 20 3 | mala 46 3 t2 | mochila 48 3');
        p.put('acampamento 1 16 | acampamento 9 16 t2 | barril-chamas 7 17 | cadeira 6 18 r2 t4 | cadeira 8 18 r2 | caixa 3 18 | caixa 4 18 t1 | sofa 16 18 w3 r2 t4 | mesa 18 16.4 w2 | barril 20 18 t1 | banco 24 18 r2 | banco 32 18 r2 | lixeira 27 18 r2 | venda 36 18 r2 t1 | gosma 40 16 w3 h2 | gosma 36.5 12 t1 | casulo 43 16 | teia 57 15 | pedregulho 47 15 w3 h2 | pedregulho 51 16 w3 h3 t1 | pedregulho 55 17 | bloco 48 18 | pedra 45 15 | pedra 54 15 t1 | pedra 47 12 | pedra 58 12 | sucata 0 11');
        p.put('gerador 4 20 x | painel-eletrico 9 20 | painel-eletrico 10 20 | painel-eletrico 11 20 | bancada 13 20 w3 | valvula 15 22 | tubulacao 4 22 w5 t1 | combustivel 10 21.4 w1.5 h1.5 | caixa-metal 14 22 t1 | console 25 20 w4 x | cadeira 26 21 r2 t3 | rack 31 20 w2 | cofre 32 22 | arquivo 25 22 r2 | arquivo 26 22 r2 | mesa 28 22 w2 r2 t3 | vaso-sanitario 43 20 | vaso-sanitario 47 20 | biombo 44 20 r1 w2 | biombo 48 20 r1 w2 | pia 50 20 | pia 51 20 | pia 52 20 | sangue 50 21 | corpo 51 21.6 r1 | lanterna 48 22 r3');
        p.light('12 3 4 fria .45 | 31 3 5 fria .5 | 49 3 4 vermelha .5 | 12 8.8 5 fria .55 | 45 9 5 vermelha .45 | 24 16.5 4 fria .4 | 10 21.5 4 quente .55 | 29 21.5 4 ciano .4 | 42 16 4 verde .45');
        return p.entry('0 12 Túnel do oeste | 59 12 Túnel do leste | 14 4 Escada da bilheteria');
      }], ['Bilheteria', () => {
        const p = plan(60, 24, 'F');
        p.room('cA', 6, 0, 48, 20).fill('b', 0, 8, 7, 5).fill('A', 0, 7, 7, 1).fill('A', 0, 13, 7, 1).fill('b', 53, 8, 7, 5).fill('A', 53, 7, 7, 1).fill('A', 53, 13, 7, 1).fill('d', 11, 1, 10, 18).fill('d', 37, 1, 16, 18);
        p.fill('G', 21, 1, 1, 6).fill('G', 21, 14, 1, 5).fill('G', 36, 1, 1, 6).fill('G', 36, 14, 1, 5).room('hG', 25, 7, 8, 6).room('iA', 25, 0, 8, 5).room('dA', 22, 15, 14, 5).fill('A', 28, 15, 1, 5);
        p.door('escada 13 1 down | escada 43 1 down | escada 13 16 down | porta 32 9 | porta 28 4 locked | porta 25 15 | porta 31 15 | janela 26 12 w3 | janela 26 7 w3 broken');
        p.rep(3, 0, 2, 'catraca 21 7.5 | catraca 36 7.5');
        p.put('balcao 26 11 w5 r2 t2 | cadeira 27 10 | cadeira 29 10 | mesa-computador 26 8 t3 x | arquivo 28 8 | cofre 30 8 | terminal 24 8 r1 x | terminal 24 9 r1 x | terminal 24 10 r1 | gondola 26 1 w4 | gondola 26 3 w2 r2 | geladeira 31 1 | caixa 31 3 | vaso-sanitario 23 18 r2 | vaso-sanitario 26 18 r2 | pia 24 16 | biombo 25 17 r1 w2 | vaso-sanitario 30 18 r2 | vaso-sanitario 34 18 r2 | pia 33 16 | biombo 32 17 r1 w2 | lavatorio 34 16');
        p.rep(3, 0, 6, 'pilar 9 3 | pilar 17 3 | pilar 40 3 | pilar 49 3').patch('t', 50, 14, 5, 4, 2, 'dcb').patch('t', 57, 10, 3, 3, 5, 'b');
        p.put('banco 7 1 | banco 7 18 r2 | banco 18 1 | banco 46 1 | venda 11 1 t1 | venda 12 1 | venda 39 1 t2 | lixeira 10 1 | lixeira 38 18 r2 | planta 22 13 | tela 47 18 w4 r2 | tela 7 5 r3 w3 x | tapete 38 9 w4 h2.6 t2 | banca 41 15 r2 t1 | banca 45 15 r2 x | caixa 48 16 | bloco 55 9 | bloco 54 11 r1 | pedregulho 57 8 w3 h3 | pedregulho 56 11 t1 | pedra 51 12 | barricada 5 9 r1 t1 | barricada 5 11 r1 | barril-chamas 8 10 | sacos-areia 10 9 w3 r1 | corpo 15 9 r1 | arma 14 11 | sangue 16 10 | mochila 47 6 | pneus 2 12 | moto 2 8 r1 x | cone 3 12 | neon 4 8 x');
        p.light('9 10 5 fogo .4 | 16 9 5 fria .5 | 29 9.5 5 fria .6 | 29 2.5 3.5 quente .5 | 44 9 5 vermelha .45 | 32 17 4 fria .4 | 3 10 4 fria .5');
        return p.entry('0 10 Escada da rua');
      }]]
    },
    {
      id: 'viaduto', name: 'Viaduto Quebrado', env: 'Cidade', use: 'Emboscada, combate', state: 'Em ruínas', dark: 0.62, foes: ['Saqueador de Ferro-Velho', 'Mutante Radioativo'],
      about: 'A pista passa 6 m acima da avenida e acaba no ar. Lá embaixo, entre os destroços, vive um acampamento.',
      floors: [['Pista e avenida', () => {
        const p = plan(50, 20, 'l');
        p.patch('n', 6, 1, 6, 2, 1).patch('n', 42, 17, 7, 3, 4).patch('t', 15, 17, 4, 2, 2).patch('t', 36, 1, 5, 2, 3).fill('b', 21, 0, 9, 20).fill('c', 20, 0, 1, 20).fill('c', 30, 0, 1, 20);
        const ends = [[18, 32], [19, 31], [20, 30], [19, 31], [18, 32], [20, 31], [21, 30], [19, 29], [18, 31]]; // onde a pista quebrou, linha por linha
        ends.forEach(([a, b], i) => { const y = 4 + i; p.fill('k', a + 1, y + 1, 1, 1).fill('k', 1, 13, 18, 1).fill('k', 33, 13, 17, 1); p.fill('b', 0, y, a, 1).fill('t', a, y, 1, 1).fill('t', b, y, 1, 1).fill('b', b + 1, y, 50, 1); });
        p.fill('H', 0, 4, 17, 1).fill('H', 0, 12, 7, 1).fill('H', 9, 12, 8, 1).fill('H', 34, 4, 16, 1).fill('H', 33, 12, 17, 1);
        p.patch('t', 25, 9, 3.4, 4, 2, 'bck').patch('t', 28.5, 10, 2, 1.5, 1, 'bck');
        p.put('faixa-pista 0 8 w17 t1 | faixa-pista 33 8 w17 t1 | faixa-pista 25 0 r1 w4 | faixa-pista 25 15 r1 w5 | faixa-perigo 16 6 r1 w5 | faixa-perigo 33 6 r1 w5');
        p.put('carro 1 5 r1 t1 | carro 6 5.4 r1 t4 | carro 2 9.4 r3 t2 | van 7 9.6 r3 t1 | carro 12 9 a70 t5 | moto 11 6 a120 t2 | cone 15 6 | cone 15 8 | cone 15 10 | barricada 13 5.4 a20 t1 | mala 5 8 t1 | mala 4 8 | corpo 10 7 r1 t2 | sangue 11 8');
        p.put('caminhao 37 5.2 r3 t2 | carro 44.6 5.2 r3 t0 | carro 35 9.2 r1 t3 | carro 39 9.6 a80 t1 | van 44 9.5 r1 t3 | barril-chamas 34 10 | sacos-areia 34 5 r1 w2 | sacos-areia 34 9 r1 w1 | caixa 36 11 | pneus 43 11 | mochila 42 8 t1 | arma 34 7');
        p.put('carro 23 6 a35 t2 | explosao 23 9 | bloco 26 5 a30 w3 | bloco 22 11 a100 w2 | bloco 27 12 a15 w3 | pedregulho 25 9.4 w3 h2 | pedregulho 28 9 t1 | pedra 22 4 | pedra 28 6 t1 | pedra 24 13 | pedra 29 14 | sucata 27 2 | semaforo 20 1 | semaforo 30 16 r2 | bueiro 23 17 | hidrante 30 3 | cabos 19 14 w3');
        p.door('escada-mao 7 12 up');
        p.put('acampamento 3 15 | acampamento 8 17.8 t2 | acampamento 12 14.4 t1 | fogueira 6 17 | cadeira 5 16 r3 t4 | cadeira 7 15.6 r1 t1 | cadeira 5 18 r3 t2 | tronco 10 16.6 a10 | barril-chamas 16 16 | caixa 1 15 | caixa 1 16 t1 | caixa-metal 2 18 t1 | mesa 14 18 t0 | barril 13 18 t1 | sofa 17 17 w2 r1 t1 | lanterna 16 17 r3 | moto 18 14.4 t2 | tapete 9 14 w2 h2 t4 | cama 0.6 17.2 w1.4 h1.8 t3');
        p.put('acampamento 34 15 t1 | acampamento 39 16.6 | barril-chamas 37 15 | cadeira 36 17 r2 t2 | cadeira 38 16 r1 | pneus 42 15 | pneus 43 16 | sucata 44 14 w2.6 h2.6 | mesa-virada 32 18 | caixa 33 14 | trailer 47 15.6 t1 | poste 31 18 r2 x | poste 19 0 x | arvore-seca 1 1 | arvore-seca 13 1 | arvore-seca 44 0 | arvore-seca 41 17.6 | arbusto 5 1 t1 | arbusto 4 0 t1 | arbusto 47 2 t2 | pedra 11 2 | pedra 33 1 | sucata 35 0.6 | carro 38 0.6 r1 t5 | van 7 0.4 r3 t3 x | barril-toxico 16 2 | bueiro 27 18');
        p.light('9 8 5 fria .35 | 41 8 5 fogo .45 | 25 8 5 fogo .5 | 26 17 5 fria .4 | 15 16 4 quente .5');
        return p.entry('0 9 Pista, lado esquerdo | 49 9 Pista, lado direito | 25 19 Avenida, embaixo | 10 19 Acampamento');
      }]]
    },
    {
      id: 'terracos', name: 'Terraços da Zona Alta', env: 'Cidade', use: 'Fuga, combate', dark: 0.66, foes: ['Drone de Segurança', 'Mecha de Contenção'],
      about: 'Quatro telhados com vãos de 2 a 4 casas entre eles. Quem erra o salto cai na rua.',
      floors: [['Telhados', () => {
        const p = plan(40, 40);
        p.room('aH', 0, 0, 19, 16).room('jH', 21, 0, 19, 15).room('iH', 0, 20, 17, 20).room('aH', 19, 18, 21, 22);
        // trechos sem mureta, por onde se salta
        p.fill('a', 18, 4, 1, 3).fill('j', 21, 4, 1, 3).fill('a', 4, 15, 3, 1).fill('i', 4, 20, 3, 1).fill('j', 28, 14, 4, 1).fill('a', 28, 18, 4, 1).fill('i', 16, 29, 1, 3).fill('a', 19, 29, 1, 3).fill('g', 12, 15, 1, 6);
        p.room('fA', 0, 0, 7, 6).room('hA', 33, 0, 7, 7).room('aA', 33, 33, 7, 7).room('iC', 0, 32, 8, 8);
        p.door('porta 6 3 | porta 36 6 | porta 36 33 locked | porta 7 35 | janela 2 5 w3 | janela 2 32 w3 | escada 1 1 down | escada 37 1 down | escada 37 36 down');
        p.put('exaustor 8 1 w4 | exaustor 8 4 w2 | caixa-dagua 15 1 w3 h3 | tubulacao 11 5 w4 t1 | tubulacao 10 6 r1 w5 t1 | valvula 10 11 | painel-eletrico 5 1 | caixa-metal 5 4 | antena 1 7 | antena 1 10 | gerador 4 7 t2 | cabos 3 9 w3 | claraboia 13 8 w4 h3 | exaustor 1 13 w2 h2 | caixa 8 13 | caixa 9 13 t1 | barril 8 12 | neon 8 10.4 x | holofote 17 13 r1 | emergencia 17 7 | cadeira 7 11 a40 t4 | lixeira 14 13 t1 | sacos-areia 14 4 w3');
        p.fill('o', 23, 8, 6, 4).fill('n', 22, 1, 5, 2).fill('i', 31, 8, 8, 6);
        p.put('canteiro 22 3 w5 | canteiro 22 13 w5 | arbusto 22 1 | arbusto 23 2 t1 | arbusto 26 1 | arvore 24 1 t1 | planta 29 1 | sofa 28 2 w3 t3 | poltrona 27 4 r3 t3 | mesa 29 4 w2 t3 | poltrona 31 4 r1 t3 | cadeira 23 7 r2 t4 | cadeira 25 7 r2 t4 | cadeira 27 7 r2 t4 | bebidas 32 8 w3 | balcao 32 10 w3 t1 | banqueta 32 11 t3 | banqueta 34 11 t3 | jukebox 38 8 | mesa-redonda 36 10 t3 | cadeira 35.4 12 r2 t3 | cadeira 38 11 r1 t3 | holoprojetor 30 11 t1 | planta 38 13 | planta 34 13 | cama 34 1 t3 | guarda-roupa 34 4 r2 | televisao 36 4 r2 | tapete 34 3 w3 h1 t3 | emergencia 28 13 | emergencia 31 13');
        p.put('claraboia 9 22 w4 h3 | caixa-dagua 13 21 t2 | exaustor 1 22 | antena 13 24 | tubulacao 3 26 w6 t2 | canteiro 1 28 w4 h2 | canteiro 1 30.6 w4 h1 | mesa-redonda 8 28 | cadeira 7 28.5 r3 t1 | cadeira 10 28.5 r1 t1 | cadeira 8.5 27 t1 | barril-chamas 11 30 | sofa 11 32 w3 r2 t1 | caixa 14 34 | caixa 14 35 t1 | pilha-caixas 9 37 | barril 12 38 t1 | barril 13 38 | moto 15 37 | arvore-seca 11 34 | lampada 6 24 t1 | bandeira 3 24 t2');
        p.put('beliche 1 33 | beliche 3 33 t1 | fogao 5 33 | geladeira 6 33 | mesa 2 37 t0 | cadeira 2.5 36 t1 | sofa 5 38 w2 r2 t4 | estante 1 38 w3 r2');
        p.put('claraboia 21 20 w5 h2 | claraboia 21 24 w5 h2 | exaustor 33 20 w4 | exaustor 33 23 w4 | tubulacao 28 21 r1 w5 | caixa-dagua 37 26 t1 | pouso 23 28 w7 h7 t1 | drone-desligado 26 31 | drone-desligado 31 27 | caixa-metal 32 29 t2 | caixa-metal 32 30 | sacos-areia 21 37 w5 | sacos-areia 20 35 r1 w2 | arma 23 36 r2 | tela 27 38 w5 t2 r2 | neon 21 19 t3 | holofote 24 19 | holofote 38 19 | emergencia 28 19 | emergencia 31 19 | painel-eletrico 38 30 r1 | camera 32 34 | caixa 35 31 | gerador 36 29 t0 | rack 34 38 w2 r2 | terminal 34 34 | bueiro 22 27');
        p.light('9 8 6 fria .5 | 26 5 6 quente .6 | 26 10 5 ciano .6 | 35 10.5 5 rosa .55 | 8 27 6 quente .5 | 4 36 4 quente .65 | 26 31.5 6 fria .5 | 35 21 5 vermelha .4 | 36 3 4 roxa .6 | 36 36 4 ciano .5');
        return p.entry('3 9 Telhado das máquinas | 35 5 Cobertura de luxo | 9 34 Telhado dos barracos | 35 32 Telhado do painel');
      }]]
    },
    {
      id: 'escritorios', name: 'Andar de Escritórios', env: 'Cidade', use: 'Infiltração, combate', dark: 0.4, foes: ['Drone de Segurança', 'Mecha de Contenção'],
      about: 'Baias baixas no meio, salas de vidro na janela e o servidor trancado no fundo.',
      floors: [['27º andar', () => {
        const p = plan(40, 30);
        p.room('hA', 0, 0, 40, 30).fill('d', 1, 10, 8, 10).room('hG', 8, 0, 9, 8).room('hG', 16, 0, 9, 8).room('iG', 24, 0, 16, 9).fill('A', 8, 0, 32, 1).fill('A', 39, 0, 1, 9).room('aA', 0, 0, 9, 8).room('dA', 0, 21, 10, 9).room('eA', 9, 23, 6, 7).room('eA', 14, 23, 6, 7).room('aA', 19, 23, 10, 7).room('gB', 28, 19, 12, 11);
        p.door('automatica 12 7 | automatica 20 7 | automatica 28 8 locked | porta 6 7 locked | automatica 5 21 | porta 12 23 | porta 17 23 | porta 23 23 | blindada 33 19 locked | janela 10 0 w5 | janela 18 0 w5 | janela 27 0 w4 | janela 34 0 w4 | janela 39 2 w5 | janela 39 11 w6 | janela 2 29 w4 | janela 0 23 w4 | elevador 1 11 | elevador 1 14 open | elevador 1 17 | escada 1 1 down');
        // baias: uma espinha de meia-parede com um dente a cada quatro casas, mesas dos dois lados
        [12, 18].forEach((y, k) => { const n = k ? 3 : 6; p.fill('H', 13, y, n * 4 + 1, 1); for (let i = 0; i <= n; i++) p.fill('H', 13 + i * 4, y - 2, 1, 5); p.rep(n, 4, 0, 'mesa-computador 14 ' + (y - 1) + ' r2 t' + k + ' | cadeira 14.5 ' + (y - 2) + ' t3 | mesa-computador 14 ' + (y + 1) + ' t' + (k + 2) + ' | cadeira 14.5 ' + (y + 2) + ' r2 t3 | arquivo 16 ' + (y - 1) + ' r2').rep(Math.ceil(n / 2), 8, 0, 'planta 16 ' + (y + 1)); });
        p.put('balcao 10 13 w4 r1 t2 | cadeira 11 14.5 r1 t3 | sofa 5 10 w3 t3 | sofa 5 19 w3 r2 t3 | planta 1 10 | planta 8 10 | planta 1 19 | planta 8 19 | holoprojetor 5 14 t0 | tapete 3 12 w5 h6 t1 | tela 10 18 w2 r1 | bebedouro 9 20');
        p.put('mesa-reuniao 10 3 w5 h2 | cadeira 11 2 t3 | cadeira 13 2 t3 | cadeira 11 5 r2 t3 | cadeira 13 5 r2 t3 | cadeira 9 3.5 r3 t3 | cadeira 15 3.5 r1 t3 | tela 10 1 w5 | planta 15 6 | mesa-reuniao 18 3 w5 h2 | cadeira 19 2 t3 | cadeira 21 2 t3 | cadeira 19 5 r2 t3 | cadeira 21 5 r2 t3 | cadeira 17 3.5 r3 t3 | tela 18 1 w5 t2 | planta 23 6 | planta 17 6');
        p.put('mesa 33 3 w4 h2 t3 | cadeira 34.5 2 t0 | poltrona 33 6 r2 t3 | poltrona 35 6 r2 t3 | tapete 31.5 2 w7 h5 t0 | estante 25 1 w4 | cofre 38 1 | sofa 25 4 w3 r3 t3 | mesa 26.4 4.6 w1.4 t3 | bebidas 29 7 w3 r2 | planta 38 7 | planta 30 1 | bandeira 31 1 t3');
        p.put('rack 1 5 w2 r2 | painel-eletrico 4 1 | painel-eletrico 5 1 | caixa-metal 7 1 | caixa 7 2 | lavatorio 7 5 r1 | estante 3 6 w3 r2 t1');
        p.put('geladeira 1 22 | fogao 2 22 | pia 3 22 | venda 8 22 t1 | mesa-redonda 2 25 t2 | cadeira 1 25.5 r3 t1 | cadeira 4 25.5 r1 t1 | cadeira 2.5 27 r2 t1 | mesa-redonda 6 25 t2 | cadeira 5 25.5 r3 t2 | cadeira 8 25.5 r1 t2 | cadeira 6.5 24 t2 | televisao 5 28 r2 | planta 1 28 | lixeira 8 28');
        p.put('vaso-sanitario 10 28 r2 | vaso-sanitario 13 28 r2 | biombo 11.6 27 r1 w2 t0 | pia 10 24 | pia 13 24 r1 | vaso-sanitario 15 28 r2 | vaso-sanitario 18 28 r2 | biombo 16.6 27 r1 w2 t0 | pia 15 24 | pia 18 24 r1');
        p.put('estante 20 24 w3 t1 | estante 25 24 w3 t1 | arquivo 20 28 r2 | arquivo 21 28 r2 | arquivo 22 28 r2 | arquivo 23 28 r2 | arquivo 24 28 r2 | impressora 27 28 r2 | impressora 27 26 r1 | caixa 26 28 | mesa 22 26 w3 t3');
        p.put('rack 30 21 w3 | rack 35 21 w4 | rack 30 23 w3 | rack 35 23 w4 | rack 30 25 w3 | rack 35 25 w4 | console 33 28 w3 r2 | cadeira 34 27 t3 | painel-eletrico 29 20 | painel-eletrico 38 20 | cabos 33 21.5 r1 w5 | nucleo 37 27 w1.6 h1.6 t0 | terminal 32 20 | emergencia 35 20 | camera 29 28 r3');
        p.put('impressora 27 17 | impressora 28 17 | bebedouro 26 17 | planta 38 15 | planta 38 18 | sofa 33 15 w3 t3 | mesa 33.5 16.4 w2 t3 | poltrona 31 16 r3 t3 | poltrona 37 16 r1 t3 | venda 30 18 r2 t2 | camera 38 9 r1 | camera 9 8 r3 | lixeira 29 18 | arquivo 9 9 r3 | arquivo 9 10 r3 | arquivo 9 11 r3');
        p.light('4.5 12 5 fria .8 | 4.5 18 5 fria .8 | 12.5 4 5 fria .7 | 20.5 4 5 fria .7 | 32 4 6 quente .75 | 17 11 5 fria .7 | 25 11 5 fria .7 | 34 13 5 quente .6 | 17 17 5 fria .7 | 24 18 5 fria .6 | 33 17 4 fria .6 | 5 25 5 quente .75 | 11.5 26 3 fria .7 | 16.5 26 3 fria .7 | 24 26 4 fria .5 | 34 24.5 6 ciano .7 | 4 4 4 fria .45');
        return p.entry('4 14 Elevadores | 3 3 Escada de emergência | 34 14 Janela da fachada');
      }]]
    },
    {
      id: 'deposito', name: 'Depósito de Carga', env: 'Indústria', use: 'Combate, infiltração', dark: 0.55, foes: ['Drone de Segurança', 'Mecha de Contenção', 'Saqueador de Ferro-Velho'],
      about: 'Corredores entre pilhas de contêineres, docas abertas e uma passarela de grade cortando o galpão.',
      floors: [['Galpão', () => {
        const p = plan(40, 30, 'b');
        p.room('aB', 0, 0, 40, 26).room('iA', 0, 0, 11, 7).fill('G', 3, 6, 4, 1).room('fA', 30, 0, 10, 7).fill('g', 1, 13, 38, 2);
        p.door('garagem 4 25 w4 open | garagem 18 25 w4 | garagem 32 25 w4 open | porta 10 3 | porta 8 6 | blindada 30 3 locked | porta 39 18 | janela 0 2 w2 | escada 1 10 up | escada 37 15 r2 down');
        p.put('mesa-computador 1 1 | cadeira 1.5 2 r2 | mesa-computador 5 1 | cadeira 5.5 2 r2 | arquivo 8 1 | arquivo 9 1 | sofa 1 5 w3 r2 t3 | estante 1 3 w1 r3 | bebedouro 9 5 r1 | planta 7 5 | gerador 31 1 | gerador 34 1 t2 | painel-eletrico 37 1 | painel-eletrico 38 1 | tubulacao 31 4 w4 | valvula 35 4 | barril 38 5 | barril 37 5 t2 | cabos 33 5');
        p.put('conteiner 13 2 r1 t0 | conteiner 18 2 r1 t1 | conteiner 23 2 r1 t2 | conteiner 13 5 r1 t4 | conteiner 23 5 r1 t3 | pilha-caixas 18 5 | caixa 20 5 | caixa 21 6 t1');
        p.put('conteiner 5 8 t1 | conteiner 8 8 t3 | conteiner 13 8 t0 | conteiner 16 8 t2 | conteiner 22 8 t4 | conteiner 25 8 t1 | conteiner 30 8 t0 | conteiner 33 8 t3 | pilha-caixas 19 9 | caixa-metal 11 9 | caixa-metal 11 10 t1 | caixa 28 11 | caixa 28 10 t1 | barril 36 8 | barril 37 8 t1 | barril 36 9 t2');
        p.put('conteiner 2 16 r1 t2 | conteiner 2 19 r1 t0 | conteiner 9 16 t4 | conteiner 12 17 t1 | conteiner 24 16 r1 t3 | conteiner 24 19 r1 t1 | conteiner 30 16 t2 | conteiner 33 17 t4 | esteira 15 21 w8 | caixa 16 20.9 | caixa 19 20.9 t1 | caixa-metal 21 20.9 t2 | empilhadeira 17 16 r3 | empilhadeira 28 22 r1 | pilha-caixas 20 16 | pilha-caixas 1 22 | pilha-caixas 14 23 | caixa 16 24 | sacos-areia 28 24 | barricada 9 23 | barricada 24 23');
        p.put('van 5 26 r2 | van 33 26 r2 t1 | poste 1 27 t1 | poste 38 27 t1 | cone 9 27 | cone 10 28 | cone 30 27 | cacamba 14 27 | cacamba 16 27 t1 | lampada 12 12 t2 x | camera 20 1 | camera 1 24 r2');
        p.light('7 14 8 fria .75 | 20 13 8 fria .75 | 33 14 8 fria .75 | 11 22 7 fria .65 | 26 22 7 fria .65 | 5 3.5 5 quente .75 | 35 3 5 fogo .55 | 20 4 6 fria .5');
        return p.entry('6 29 Doca oeste | 34 29 Doca leste | 38 18 Porta de serviço');
      }]]
    },
    {
      id: 'heliponto', name: 'Heliponto', env: 'Indústria', use: 'Chefe, resgate', dark: 0.6, foes: ['Mecha de Contenção', 'Drone de Segurança'],
      about: 'Uma pista de pouso no alto, sem parapeito, com a nave pronta para sair.',
      floors: [['Pista', () => {
        const p = plan(24, 24);
        p.octagon('f', 12, 10, 9.5, 14).octagon('a', 12, 10, 8.6, 12.9);
        p.fill('g', 10, 19, 4, 2).room('aA', 6, 20, 12, 4).fill('g', 21, 6, 1, 3).fill('g', 21, 5, 3, 6).fill('g', 0, 6, 2, 6);
        p.door('automatica 11 20 w2 | elevador 7 21 | escada 14 21 r1 down | janela 7 20 w3 | janela 14 20 w3');
        p.put('pouso 5.5 3.5 w12 h12 | aeronave 9 5.4 t0 | emergencia 7 1 | emergencia 16 1 | emergencia 3 5 | emergencia 20 5 | emergencia 3 14 | emergencia 20 14 | emergencia 7 18 | emergencia 16 18 | holofote 5 3 r3 | holofote 18 3 r1 | holofote 5 16 r3 | holofote 18 16 r1');
        p.put('combustivel 0 6 w1.6 h1.6 | combustivel 0 8 w1.6 h1.6 t1 | valvula 0 10 | tubulacao 1 11 w2 t1 | antena 22 5 | antena 22 8 | painel-eletrico 23 7 r1 | cabos 21 10 w2 | caixa-metal 3 8 t1 | caixa-metal 3 9 | caixa-metal 4 8 | pilha-caixas 17 11 | caixa 19 12 | caixa 18 13 t1 | empilhadeira 5 12 r3 | botijao 19 8 | botijao 19 9 t1 | barricada 9 17 t1 | barricada 13 17 | faixa-perigo 10 18 w4 | mala 8 12 t2 | mochila 15 13');
        p.put('terminal 10 21 | planta 10 22 | camera 13 21 | arma 9 22 r3');
        p.light('11.5 9.5 8 fria .6 | 12 21.5 4 quente .7 | 22.5 7.5 4 vermelha .45 | 1 8.5 4 fogo .5');
        return p.entry('12 21 Elevador | 11 18 Passarela');
      }]]
    },
    {
      id: 'arena', name: 'Arena Clandestina', env: 'Indústria', use: 'Duelo, chefe', dark: 0.6, foes: ['Mecha de Contenção', 'Mutante Radioativo', 'Saqueador de Ferro-Velho'],
      about: 'Uma gaiola de areia cercada de arquibancadas, com camarote, casa de apostas e o túnel dos lutadores.',
      floors: [['Arena', () => {
        const p = plan(30, 30);
        p.room('aA', 0, 0, 30, 30).room('hG', 9, 0, 12, 4).fill('A', 9, 0, 12, 1).room('dA', 0, 23, 13, 7).room('iA', 17, 23, 13, 7).fill('A', 12, 19, 1, 11).fill('A', 17, 19, 1, 11).fill('l', 13, 19, 4, 10);
        p.octagon('mI', 15, 12, 6.5, 9.5);
        p.door('cela 14 18 w2 open | cela 14 5 w2 locked | porta 11 3 | porta 6 23 | porta 23 23 | porta 12 26 | garagem 13 29 w4 | automatica 0 11 w2 open | porta 29 11 | janela 3 29 w3 | janela 22 29 w4');
        p.put('arquibancada 2 5 r3 w5 h3 t1 | arquibancada 2 13 r3 w5 h3 t2 | arquibancada 25 5 r1 w5 h3 t2 | arquibancada 25 13 r1 w5 h3 t1 | arquibancada 3 1 w5 h3 t2 | arquibancada 22 1 w5 h3 t1 | arquibancada 5 20 r2 w6 h2 t1 | arquibancada 19 20 r2 w6 h2 t2');
        p.put('sofa 10 1 w3 t3 | sofa 17 1 w3 t3 | poltrona 14 1 t1 | poltrona 15 1 t1 | mesa 13.5 2 w3 h1 t3 | bebidas 18 2 w2 r2 | planta 10 2');
        p.put('bloco 11 9 a20 | bloco 17 14 a200 | pneus 18 8 | pneus 16.8 9 | barril 11 14 t1 | barricada 14 11 a90 t1 | sangue 13 8 | sangue 16 12 | sangue 12 12 | explosao 15 8 | arma 18 11 a40 | corpo 12 10.4 a60 t2 | ossada 16 15.4 a20');
        p.put('holofote 8 4 r3 | holofote 21 4 r1 | holofote 8 19 r3 | holofote 21 19 r1 | barril-chamas 7 7 | barril-chamas 22 7 | barril-chamas 7 16 | barril-chamas 22 16 | tela 6 8 r3 w4 | tela 23 8 r1 w4 t2 | neon 1 1 t3 r3 | neon 28 1 t4 r1 | venda 1 18 r3 t1 | lixeira 1 20 | barraca-comida 27 19 r1 t2 | banqueta 26 19 | banqueta 26 20.4 | caixa 1 22 | barril 28 22 t1 | camera 14 4 | emergencia 13 19 | emergencia 16 19');
        p.put('faixa-perigo 13 20 w4 | caixa-metal 13 27 t1 | caixa-metal 13 28 | jaula 14.6 22 w2 h3 | sangue 14 26 | cabos 15 25 r1 w2 | barril-toxico 16 28');
        p.put('guarda-roupa 1 24 t1 | guarda-roupa 3 24 t1 | banco 2 26 | maca 8 24 | maca 10 24 | remedios 9 24 | pia 1 28 r2 | pia 2 28 r2 | chuveiro 9 28 r2 | chuveiro 10 28 r2 | chuveiro 11 28 r2 | biombo 8 27 r1 w2 | suporte-armas 5 28 w2 r2 | sangue 8 26 | mochila 4 26 t1');
        p.put('balcao 19 25 w5 t1 | cadeira 20 24 t2 | cadeira 22 24 t2 | cofre 18 24 | terminal 19 24 | tela 25 24 w4 | cronos 18 26 | mesa-redonda 25 26 | cadeira 24 26.5 r3 t1 | cadeira 27 26.5 r1 t1 | cadeira 25.5 28 r2 t1 | bebidas 18 28 w3 r2 | jukebox 28 28 r2 | planta 28 25');
        p.light('14.5 11.5 8 fria .85 | 3 10 4 rosa .5 | 26.5 10 4 ciano .5 | 15 1.8 5 roxa .6 | 15 24 4 vermelha .55 | 6 26 5 fria .65 | 23 26 5 quente .75 | 7 20 4 quente .45 | 22 20 4 quente .45');
        return p.entry('1 11 Porta do público | 14 28 Túnel dos lutadores | 28 11 Saída de emergência');
      }]]
    },
    {
      id: 'ferro-velho', name: 'Ferro-velho', env: 'Zona externa', use: 'Emboscada, exploração', state: 'Abandonado', dark: 0.7, foes: ['Saqueador de Ferro-Velho', 'Mutante Radioativo'],
      about: 'Montanhas de sucata, prensa, guindaste e o trailer do dono. A cerca tem um furo.',
      floors: [['Pátio', () => {
        const p = plan(40, 30, 'l');
        p.fill('b', 0, 27, 40, 3).patch('m', 9, 13, 7, 4, 1).patch('m', 28, 20, 8, 4, 4).patch('t', 5, 5, 5, 4, 2).patch('t', 33, 5, 5, 4, 7).patch('t', 18, 21, 5, 3, 5).patch('n', 2, 24, 4, 2.5, 3).patch('n', 38, 14, 2.5, 5, 8).trail('b', [20, 27, 20, 18, 14, 9], 3, 2, 'lmt');
        p.fill('I', 0, 0, 40, 1).fill('I', 0, 0, 1, 27).fill('I', 39, 0, 1, 27).fill('I', 0, 26, 40, 1).fill('b', 18, 26, 4, 1).fill('n', 0, 14, 1, 2);
        p.put('sucata 2 2 w5 h4 | sucata 7 1 w3 h3 | sucata 30 1 w6 h5 | sucata 35 6 w4 h4 | sucata 1 8 w3 h4 | sucata 2 18 w4 h4 | sucata 11 21 w4 h3 | sucata 24 9 w4 h3 | sucata 36 11 w3 h3 | sucata 7 23 w3 h2');
        p.put('esteira 11 3 w5 | prensa 16 2 | guindaste 24 3 r1 t0 | mecha 13 12 a20 | carro 5 9 r1 t0 | carro 5 12 r3 t2 | carro 9 16 a65 t4 | van 27 14 r1 t3 | carro 33 12 a200 t3 | motor 17 7 | motor 18 8 r1 | pneus 10 6 | pneus 12 6 r1 | pneus 21 9 r2 | pneus 25 24 | pneus 26 23.5 r1 | pneus 8 20 | barril 20 2 t1 | barril 21 3 t3 | barril-toxico 37 2 | barril-toxico 36.5 3.5 | combustivel 21 5 w2 h2 t1');
        p.put('trailer 35 18 | acampamento 32 23 a10 t2 | fogueira 31 20 | sofa 29 18 w2 t5 | poltrona 29 21 r3 t1 | mesa 33 19 w1 t0 | geladeira 34 17 a15 | bancada 27 1 w2 r0 | solda 11 8 | conteiner 21 14 r1 t0 | caixa 25 15.5 | caixa 26 16 t1 | caixa-metal 20 12 t3 | pilha-caixas 13 24 | barril-chamas 17 25 | barril-chamas 24 25');
        p.put('poste 16 22 r2 | poste 23 23 r2 | cone 17 27 | cone 22 27 | barricada 24 27 | bueiro 30 28 | carro 5 27 r1 t2 | sofa 12 18 w2 a30 t0 | pedra 6 7 | pedra 29 12 | cabos 18 5 w3 | explosao 9 9 | cadeira 34 23 r1 t2 | bau 33 17 | televisao 31.5 18');
        p.light('18 5 5 fria .55 | 36 20 4 quente .6');
        return p.entry('19 28 Portão | 0 14 Furo na cerca');
      }]]
    },
    {
      id: 'posto-estrada', name: 'Posto na Estrada', env: 'Zona externa', use: 'Cerco, conversa', dark: 0.7, foes: ['Saqueador de Ferro-Velho', 'Mutante Radioativo'],
      about: 'Bombas, uma loja de conveniência, a oficina e um trailer. A última luz acesa por muitos quilômetros.',
      floors: [['Posto', () => {
        const p = plan(40, 24, 'm');
        p.patch('l', 4, 14, 5, 3, 2, 'm').patch('n', 37, 14, 3, 2.4, 3, 'm').patch('l', 34, 15, 4, 2, 5, 'mn').fill('a', 7, 8, 22, 10).fill('b', 0, 18, 40, 6).fill('c', 11, 12, 4, 1).fill('c', 20, 12, 4, 1);
        p.room('dE', 7, 0, 14, 9).room('aE', 7, 0, 5, 5).room('eE', 20, 0, 5, 9).room('aC', 26, 0, 14, 11);
        p.door('automatica 13 8 w2 | janela 8 8 w4 | janela 16 8 w4 | porta 11 2 | porta 22 8 | porta 8 0 | garagem 29 10 w4 | garagem 34 10 w4 broken | janela 39 4 w3 | porta 26 5');
        p.put('estante 8 1 w3 t1 | caixa 8 3 | caixa 9 3 t1 | gondola 13 2 w5 | gondola 13 4 w5 | gondola 13 6 w3 | geladeira 13 1 | geladeira 14 1 | geladeira 15 1 | venda 16 1 | venda 17 1 t1 | balcao 9 6 w3 | cadeira 10 5 t1 | bebidas 18 1 w2 | cofre 8 5 | planta 19 7 | lixeira 12 7 | vaso-sanitario 21 1 | vaso-sanitario 23 1 | biombo 22 1 r1 w2 | pia 21 5 r3 | pia 21 6 r3 | lavatorio 23 6 r1 | sangue 23 3');
        p.put('carro 29 4 t3 | bancada 27 1 w4 | solda 32 1 | motor 34 1 | motor 35 1 r1 | pneus 38 1 | pneus 37 1 | pneus 38 2 | estante 27 8 r3 w2 t1 | braco-robotico 32 4 | moto 35 4 a30 t3 | carro 35 6 r0 t5 | combustivel 37.4 8.4 w1.5 h1.5 t1 | caixa-metal 27 3 t1 | valvula 38 4 | lampada 33 8 | faixa-perigo 28 9 w5');
        p.put('bomba-combustivel 11.4 12 | bomba-combustivel 13.6 12 t1 | bomba-combustivel 20.4 12 | bomba-combustivel 22.6 12 t1 | pilar 10 12 | pilar 15 12 | pilar 19 12 | pilar 24 12 | carro 11.5 13.4 r1 t4 | van 20 9.6 r3 t2 | combustivel 25 13 w3 h2 | valvula 25 15 | caixa-dagua 23 15.4 w2 h2 t2 | cone 16 14 | cone 18 14 | bueiro 17 16');
        p.put('trailer 2 2 t1 | cadeira 5 3 r1 t4 | cadeira 5 5 r1 t1 | fogueira 5 7 | mesa 0 7 t0 | antena 0 0 | gerador 0.4 9 t2 | cabos 2.6 8 w2 r1 | caixa 1 11 | caixa 2 11.4 a20 t1 | barril 4 0 t1 | barril-chamas 6 10 | moto 5 12 a30 t1 | sucata 1 13 w3 h3 | pneus 4.6 15 | bandeira 5 1 r1');
        p.put('neon 9 9 t1 | neon 17 9 t5 | venda 7 9 r3 t2 | banco 11 9 | lixeira 24 9 t1 | hidrante 25 9 | poste 8 16 r2 | poste 27 16 r2 t1 | caminhao 27 20 r3 t2 | carro 6 21 r1 t0 | corpo 13 20 r1 t1 | mala 15 21 | sangue 14 20 | faixa-pista 0 20.4 w20 h1 | faixa-pista 20 20.4 w20 h1 | barricada 1 19 r1 | barricada 1 21.6 r1 t1 | cone 3 23');
        p.put('arvore-seca 31 12 | arvore-seca 37 11.6 | arvore-seca 0 16 | arbusto 34 12 t2 | arbusto 38 16 t2 | arbusto 29 15 t2 | pedregulho 35 15 t1 | pedra 33 17 | pedra 3 17 | ossada 30 16.6 a30 | pedra 26 11 t2');
        p.light('13 2.5 4 fria .8 | 17 5 5 fria .8 | 9.5 2.5 3 quente .5 | 22.5 4 4 fria .6 | 30 5 6 quente .7 | 36 5 5 quente .5 | 13 13 6 fria .75 | 22 13 6 fria .75 | 34 21 5 quente .35');
        return p.entry('0 20 Estrada, oeste | 39 22 Estrada, leste | 4 8 Trailer');
      }]]
    },
    {
      id: 'mercenarios', name: 'Acampamento de Mercenários', env: 'Zona externa', use: 'Resgate, infiltração', dark: 0.72, foes: ['Mecha de Contenção', 'Drone de Segurança', 'Saqueador de Ferro-Velho'],
      about: 'Tendas em volta de uma fogueira, duas torres de vigia, veículos e uma jaula com alguém dentro.',
      floors: [['Acampamento', () => {
        const p = plan(30, 30, 'n');
        p.patch('l', 15, 15, 12, 12, 1, 'n').trail('l', [15, 29, 15, 22, 15, 15], 4, 2, 'n').patch('l', 24, 24, 5, 4, 3, 'n');
        p.fill('I', 2, 2, 26, 1).fill('I', 2, 27, 11, 1).fill('I', 17, 27, 11, 1).fill('I', 2, 2, 1, 26).fill('I', 27, 2, 1, 26).fill('l', 27, 12, 1, 2).fill('n', 2, 18, 1, 2);
        p.put('torre-vigia 3 3 | torre-vigia 24 24 r2 | tenda 7 3.4 t0 | tenda 11 3 t0 | tenda 3.4 8 r3 t0 | tenda 3.4 12 r3 t0 | tenda 16 3 w5 h5 t1');
        p.put('fogueira 13 14 | tronco 11 11.6 a10 | tronco 14.6 16 a160 | cadeira 11 14 r3 t4 | cadeira 15 13 r1 t4 | cadeira 12 16 r2 t2 | caixa 16 11 t1 | mochila 10 13 | lanterna 14 12.4 | bebidas 10 16.6 w2 a200');
        p.put('mesa-reuniao 17 9 w3 h2 | cadeira 16 9.5 r3 t3 | cadeira 20 9.5 r1 t3 | holoprojetor 21.4 6 t1 | antena 22 3 | console 24 3 w3 | gerador 25 5 t2 | cabos 23 5.4 w2 | bandeira 15 8.6 t1');
        p.put('corpo 24 9.4 t2 | jaula 23 9 w3 h3 | cadeira 22 10 r1 t3 | caixa-metal 26 9 | suporte-armas 22 12 r2 w2 | caixa-metal 25 14 t1 | caixa-metal 26 14 | caixa-metal 26 15 t2 | pilha-caixas 23 14 | pilha-caixas 24 16.4 | barril 26 17 | barril 26 18 t1 | combustivel 25 19 w2 h2');
        p.put('caminhao 4 17 t1 | carro 8.6 21 a15 t5 | moto 8.4 18 a20 t0 | moto 10 18 a340 t3 | pneus 3 25 | pneus 4 25.4 | motor 6 25 | bancada 7 25.6 w3 r2 | combustivel 3 15.6 w1 h1 t1');
        p.put('fogao 18 18 | mesa 19 18 w3 | caixa 22 18 t1 | mesa 18 21 w3 t0 | banco 18.4 20 | banco 18.4 22 r2 | barril-chamas 21 20.6 | geladeira 17 18 | biombo 22 25.4 w2 t1 | vaso-sanitario 21 26 r2');
        p.put('sacos-areia 10.4 24.6 w3 | sacos-areia 17 25 w3 | sacos-areia 8 8.6 w2 r1 | sacos-areia 22 21.6 w3 | barricada 13 28 t1 | barricada 15 28 | holofote 12 26 r2 | holofote 17 26 r2 | cone 13 26 | cone 16 26 | arma 12 23.2 r2 | mala 7 11 t1 | drone-desligado 20 14');
        p.put('arvore 0 0 | arvore 0 6 t1 | arvore 0 12 | arvore 0 21 t1 | arvore 0 28 | arvore 5 28 t1 | arvore 9 28 | arvore 20 28 t1 | arvore 25 28 | arvore 28 1 t1 | arvore 28 7 | arvore 28 16 t1 | arvore 28 22 | arvore 6 0 t1 | arvore 11 0 | arvore 17 0 t1 | arvore 22 0 | arbusto 4 0 | arbusto 15 1 | arbusto 28 11 | arbusto 0 17 t1 | arbusto 1 25 | pedregulho 20 0 | pedra 28 20');
        p.light('18.5 6 4 quente .7 | 8.5 5.5 3 quente .5 | 12.5 5 3 quente .5 | 5 9.5 3 quente .5 | 24.5 10.5 4 fria .6 | 7 21 5 fria .45 | 19.5 19.5 5 quente .5 | 15 27 5 fria .5 | 5 5 4 vermelha .4');
        return p.entry('15 29 Portão | 28 13 Cerca cortada, leste | 1 18 Cerca cortada, oeste');
      }]]
    },
    {
      id: 'cratera', name: 'Cratera Radioativa', env: 'Zona externa', use: 'Exploração, terror', state: 'Em ruínas', dark: 0.55, foes: ['Mutante Radioativo', 'Mecha de Contenção'],
      about: 'O chão desce em degraus até 6 m abaixo da borda. No fundo, a nave que abriu o buraco ainda vaza.',
      floors: [['Cratera', () => {
        const p = plan(40, 40, 'm');
        p.patch('l', 6, 34, 6, 5, 1, 'm').patch('l', 34, 6, 6, 4, 2, 'm').patch('n', 4, 8, 3, 4, 3, 'm');
        // dois degraus: a borda de pedra e, dentro dela, o chão mais baixo; as trilhas abrem as descidas
        p.patch('F', 20, 20, 16.7, 16.3, 2).patch('l', 20, 20, 14.9, 14.5, 2).patch('F', 20, 20, 10.7, 10.3, 4).patch('k', 20, 20, 8.9, 8.5, 4).patch('t', 20, 20, 4.6, 4.2, 1);
        p.trail('l', [3, 24, 7, 23, 11, 23], 3.4, 1, 'F').trail('k', [11, 22, 14, 21], 3, 2, 'F').trail('l', [31, 3, 29, 9], 3.4, 3, 'F').trail('t', [38, 2, 31, 9, 25, 15, 21, 19], 3.2, 1).trail('l', [22, 37, 22, 32], 3, 4, 'F').trail('k', [23, 31, 23, 27], 3, 4, 'F');
        p.patch('r', 14, 19, 2.6, 2, 3, 'k').patch('r', 24, 24, 3, 1.8, 5, 'kt').patch('r', 11, 29, 2.4, 1.6, 1, 'l').patch('r', 30, 21, 1.6, 2.6, 4, 'l').patch('r', 17, 9, 2.4, 1.2, 2, 'l').patch('o', 35, 33, 3, 2, 3, 'm');
        p.put('destrocos-nave 17.6 17.4 | sucata 24 13 w3 h3 | sucata 14 23 | bloco 28 11 a40 | bloco 23 15 a120 w3 | explosao 21 13 w3 h3 | explosao 27 9 | explosao 33 6 | pedregulho 15 14 t1 | caixa-metal 23 21 a20 t2 | caixa-metal 23 19 a70 t3 | corpo 19 23 a80 t1 | corpo 25 18 a200 | cristal-eter 18 14 | nucleo 21 22.4 w1 h1 t2 | barril-toxico 16 22 | barril-toxico 16.8 22.8 | barril-toxico 23 22');
        p.put('casulo 15 25 | casulo 12.2 16 r1 | gosma 11 12 w3 h3 | gosma 28 27 w2 h2 | gosma 20 27 | cogumelos 12 11 | cogumelos 15 12 | cogumelos 27 33 | cogumelos 31 17 | cogumelos 9 26 | ossada 9 18 a30 | ossada 25 33 a340 | ossada 30 25 a80 | teia 8 13 | cristal-apagado 27 16 | arvore-seca 10 8 | arvore-seca 31 32 | mochila 24 28 | cristal-eter 32 27 t1');
        p.put('arvore-seca 2 2 | arvore-seca 38 11 | arvore-seca 4 27 | arvore-seca 28 37 | arvore-seca 13 0 | arbusto 7 3 t2 | arbusto 38 20 t2 | arbusto 1 15 t2 | arbusto 13 39 t2 | arbusto 34 29 t2 | pedregulho 1 12 t1 | pedregulho 36 25 | pedregulho 8 36 | pedregulho 22 1 t1 | van 0 19 a100 t3 | cadeira 3 18 r1 t4 | fogueira-apagada 1 17 | acampamento 1 23 t2 | antena 33 35 | caixa 32 37 | caixa 31 36.4 a30 t1 | gerador 35 36.6 t2 x');
        p.scatter(['pedra', 'pedra t1', 'pedra t2'], 26, 3, 'mlk');
        p.light('20 20 7 verde .6 | 14 19 4 verde .6 | 24.5 24 4 verde .6 | 11 29 3.5 verde .5 | 30 21 3.5 verde .5 | 17 9 3 verde .5');
        return p.entry('0 24 Trilha do oeste | 22 39 Trilha do sul | 39 1 Rastro da queda');
      }]]
    },
    {
      id: 'comboio', name: 'Comboio Parado', env: 'Zona externa', use: 'Emboscada, combate', state: 'Abandonado', dark: 0.35, foes: ['Saqueador de Ferro-Velho', 'Mecha de Contenção', 'Drone de Segurança'],
      about: 'Três caminhões bloqueados na estrada, uma trincheira de um lado e pedras do outro.',
      floors: [['Estrada', () => {
        const p = plan(60, 16, 'm');
        p.patch('n', 8, 1, 7, 1.6, 1, 'm').patch('l', 30, 1, 8, 1.6, 2, 'm').patch('n', 52, 1, 6, 1.4, 3, 'm').fill('b', 0, 4, 60, 6).fill('l', 0, 3, 60, 1).fill('l', 0, 10, 60, 1);
        p.trail('l', [6, 13, 16, 14, 27, 12.6, 38, 14, 52, 13], 2.4, 1, 'm').patch('t', 53, 7, 3, 3, 2, 'bl').patch('t', 21, 8, 2, 1.6, 4, 'b');
        p.put('faixa-pista 0 6.6 w20 h1 | faixa-pista 20 6.6 w20 h1 | faixa-pista 40 6.6 w12 h1');
        p.put('caminhao 11 5 r3 t1 | caminhao 26 5 r3 t2 | caminhao 41 5.2 a262 t0 | carro 5 7 a80 t5 | van 21 4 a60 t1 | carro 34.5 7 a290 t3');
        p.put('carro 51 4 r0 t5 | tronco 52 7.4 a70 | pedregulho 54 7 w3 h3 | pneus 51 8.4 | pneus 50 9.4 | barril-chamas 50 4.4 | barricada 53 5 a80 t1 | explosao 48.6 7 w2.6 h2.6 | explosao 20 7.4 | explosao 38 8.6 | explosao 31 3 | sucata 56 4');
        p.put('caixa 25 4 a20 t1 | caixa 24 6.6 a50 | caixa-metal 23 7.6 a15 t1 | pilha-caixas 22.6 9 a10 | caixa-metal 25 9 a70 t2 | caixa 39.4 5 a30 | caixa-metal 39 7 a60 | bau 26 9.2 | corpo 34 5 r1 t2 | corpo 19 5.4 a60 t1 | corpo 47 8.4 a110 t0 | corpo 9.4 8 a200 t2 | sangue 18 6 | sangue 46 8 | sangue 10 9 | arma 35.6 5.8 a30 | arma 48 5.4 a120 | mochila 20 9 t1 | mala 37 5 t2 | drone-desligado 31 9');
        p.rep(5, 9, 0, 'sacos-areia 9 11.4 w4 | sacos-areia 14 11.6 w2 a10');
        p.put('caixa-metal 8 14 t1 | caixa 17 14.6 | caixa-metal 29 13 t1 | suporte-armas 33 14.6 w2 r2 | lanterna 23 14 | mochila 40 14.4 t1 | caixa 44 13.6 t1 | acampamento 2 12.4 t2 | fogueira-apagada 5 14 | cadeira 5 12 t4 | antena 54 12.6 | caixa-metal 56.6 13 t2 | caixa 57 14 t1 | moto 50 13.4 a60 t0 | moto 48 14 a100 t1');
        p.put('pedregulho 1 0 t1 | pedregulho 14 0.4 w3 h2 | pedregulho 23 0 t1 | pedregulho 36 0.6 w3 h3 | pedregulho 44 0 | pedregulho 57 1 t1 | arvore-seca 5 0.6 | arvore-seca 19 0 | arvore-seca 40 0.4 | arvore-seca 49 0 | arvore-seca 28 0 | arbusto 10 1 t2 | arbusto 33 2 t2 | arbusto 47 2 t2 | arbusto 54 1 t2 | arbusto 1 15 t2 | arbusto 59 11 t2 | arbusto 31 15 t2 | pedra 12 2 | pedra 26 2 t1 | pedra 42 2 | pedra 20 15 | pedra 6 10');
        p.light('50.5 5 5 fogo .6 | 22 7 4 fogo .4');
        return p.entry('0 6 Retaguarda | 59 8 Bloqueio | 30 15 Trincheira | 38 0 Pedras do norte');
      }]]
    },
    {
      id: 'caverna', name: 'Caverna de Éter', env: 'Subterrâneo e abismo', tag: 'Subterrâneo', use: 'Exploração, chefe', state: '', dark: 0.86, foes: ['Mutante Radioativo'],
      about: 'Galerias iluminadas só pelos cristais, com um lago escuro e uma fenda que corta o salão.',
      floors: [['Galerias', () => {
        const p = plan(40, 30, 'F');
        p.patch('k', 8, 23, 5.5, 3.6, 1).patch('k', 19, 13, 9.5, 6.2, 2).patch('k', 8, 7, 5.2, 3.8, 3).patch('k', 33, 7, 4.8, 3.6, 4).patch('k', 31, 21, 6.4, 5.4, 5);
        p.trail('k', [4, 29, 6, 24], 3, 1).trail('k', [10, 21, 16, 16], 3, 2).trail('k', [8, 9, 13, 12], 3, 3).trail('k', [26, 11, 31, 8], 3, 4).trail('k', [24, 17, 28, 20], 3, 5).trail('k', [5, 20, 5, 10], 2, 6).trail('k', [33, 10, 34, 17], 2, 7);
        p.patch('l', 8, 23, 3.4, 2, 6, 'k').patch('l', 14, 11, 3, 2.4, 7, 'k').patch('m', 31, 21, 5.6, 4.4, 8, 'k').patch('o', 32, 22, 4.2, 3.2, 9, 'km').patch('p', 32.5, 22.3, 2.4, 1.7, 1, 'o').patch('s', 34, 6, 2, 1.4, 2, 'k').patch('t', 8, 6, 2, 1.4, 4, 'k');
        p.trail('.', [21, 5, 23, 11, 21, 15, 23, 20], 3.2, 3, 'k').trail('s', [21, 5, 23, 11, 21, 15, 23, 20], 1, 3, '.').fill('i', 19, 12, 7, 2);
        p.put('cristal-eter 12 9 w2 h2 | cristal-eter 27 13 | cristal-eter 17 17 t1 | cristal-eter 27 9 | cristal-eter 34 5 w2 h2 t1 | cristal-eter 31 5 t1 | cristal-eter 35 8 t1 | cristal-eter 28 17 | cristal-eter 35 18 | cristal-eter 29 25 | cristal-eter 5 21 | cristal-eter 4 13 | cristal-eter 11 25 t1');
        p.put('acampamento 6 5 a350 t1 | fogueira-apagada 8 8 | mochila 5 7 | corpo 10 5 a60 | sangue 10 6 | lanterna 9 9 | caixa 11 7 t1 | caixa-metal 5 9 | pedregulho 14 15 | pedregulho 26 14 t1 | pedregulho 8 20 | pedregulho 28 18.5 | ossada 15 8 a20 | cristal-apagado 18 9 | cristal-apagado 10 23 | casulo 30 8 a30 | casulo 31 7 | gosma 32 8 w2 h2 | gosma 33 14 w1.5 h1.5');
        p.scatter(['pedra', 'pedra t1', 'cogumelos', 'cogumelos t1', 'cogumelos t2', 'pedra', 'cristal-apagado'], 26, 12, 'klm');
        p.put('explosao 14 12 | bau 36 7 | tronco 5 24 a15');
        return p.entry('4 29 Entrada da caverna');
      }]]
    },
    {
      id: 'esgoto', name: 'Esgoto', env: 'Subterrâneo e abismo', tag: 'Subterrâneo', use: 'Perseguição, terror', dark: 0.88, foes: ['Mutante Radioativo', 'Saqueador de Ferro-Velho'],
      about: 'Canais, comportas e passarelas estreitas. Cinco câmaras, e nem todas estão vazias.',
      floors: [['Galerias', () => {
        const p = plan(40, 30, 'F');
        p.fill('D', 0, 10, 40, 10).fill('j', 0, 11, 40, 8).fill('o', 0, 13, 40, 4);
        p.room('jD', 0, 0, 8, 11).fill('D', 7, 0, 8, 11).fill('j', 8, 0, 6, 12).fill('r', 10, 0, 2, 13).room('jD', 17, 0, 23, 11).room('jD', 0, 19, 15, 11).room('fD', 16, 19, 10, 11).fill('D', 25, 19, 8, 11).fill('j', 26, 18, 6, 12).fill('r', 28, 17, 2, 13).room('jD', 32, 19, 8, 11);
        p.patch('p', 28, 5, 6, 2.6, 2, 'j').fill('g', 27, 1, 2, 9).fill('g', 4, 13, 2, 4).fill('g', 21, 13, 2, 4).fill('g', 35, 13, 1, 4).fill('g', 10, 6, 2, 1).fill('g', 28, 23, 2, 1).patch('r', 36, 25, 2, 2, 1, 'j').patch('t', 33.5, 28, 2, 1.4, 2, 'j').patch('t', 17, 12, 2, 1, 4, 'j');
        p.door('porta 3 10 | porta 7 4 | porta 19 10 | automatica 32 10 locked | porta 5 19 | porta 20 19 locked | secreta 25 26 | cela 32 23 broken | escada-mao 2 1 up');
        p.put('comporta 14 13.4 r1 w4 | comporta 31 13.4 r1 w4 | comporta 9.4 9.4 w3 | valvula 13 11 | valvula 32 12 r2 | valvula 13 9 t1 | faixa-perigo 13 12 w3 | tubulacao 16 11 w3 t2 | tubulacao 23 11 w6 t2 | tubulacao 37 12 w3 t1 | bueiro 7 18 | bueiro 24 18');
        p.put('painel-eletrico 5 1 | caixa-metal 6 1 | bancada 1 8 w3 r2 | botijao 6 8 t1 | botijao 6 9 | lanterna 4 6 | cabos 4 3 w2 | cadeira 5 7 a200 t4 | mochila 1 5');
        p.rep(4, 5, 0, 'pilar 20 2 t1 | pilar 20 8 t1').put('valvula 18 1 r3 t2 | valvula 38 1 r1 | tubulacao 18 3 r1 w5 | terminal 38 8 r1 | caixa 37 9 | caixa 36 9 t1 | barril-toxico 18 9 | corpo 23 8.6 r1 t1 | casulo 34 3 | gosma 32 1 t1 | teia 37 5');
        p.put('beliche 1 20 | beliche 3 20 t1 | cama 12 20 t4 | barril-chamas 7 24 | cadeira 6 23 a320 t2 | cadeira 8.4 23 a50 t4 | sofa 6 26 w3 r2 t4 | mesa 10 25 t0 | caixa 1 28 | caixa 2 28 t1 | caixa 1 27 t1 | estante 4 28 w3 r2 | tapete 9.4 22 w2.4 h1.6 t1 | fogao 10 20 | barril 11 28 t1 | barril 12 28 | mochila 9 28 t1 | lampada 3 24');
        p.put('gerador 17 21 | gerador 17 24 t2 | motor 20 22 | motor 21.4 22 r1 | motor 20 24 | console 17 28 w3 r2 x | cadeira 18 27 t3 | tubulacao 24 20 r1 w7 t1 | valvula 23 22 r1 | valvula 23 25 r1 t1 | painel-eletrico 20 20 x | painel-eletrico 21 20 x | sangue 20 27 | combustivel 22 27 w1.6 h1.6 t2');
        p.put('gosma 33 20 w3 h3 | gosma 37 27 w2 h2 | casulo 38 21 | casulo 36 20 | ossada 33 26 a20 | ossada 36.4 23 a300 | corpo 34 24 a80 t2 | cogumelos 38 24 | cogumelos 33 28 | teia 32.8 21.6 | mala 37 26 t1 | gosma 27 27 t1 w1.4 h1.4');
        p.put('caixa 9 5 | sucata 0 17 w2 h2 | corpo 24 14.4 a280 t0 | barril 26 15.4 a30 t3 | caixa 17 14 a20 | tronco 6.6 14.6 a10 | cogumelos 39 11 | cogumelos 9 18 | teia 0 11 | pedra 17 12 | lixeira 30 12 | emergencia 19 12 | emergencia 6 12 | emergencia 33 18 | emergencia 13 18');
        p.light('11 4 4 verde .5 | 29 24 4 verde .5 | 28 5 6 fria .5 | 5 14.5 4 fria .35 | 22 14.5 5 fria .4 | 7 24 5 quente .5 | 20.5 24 5 fogo .5 | 36 24 4 verde .55 | 3 5 4 quente .5');
        return p.entry('0 11 Galeria do oeste | 39 18 Galeria do leste | 2 3 Escada do bueiro');
      }]]
    },
    {
      id: 'mina', name: 'Mina Desativada', env: 'Subterrâneo e abismo', tag: 'Subterrâneo', use: 'Exploração, terror', state: 'Abandonado', dark: 0.9, foes: ['Mutante Radioativo', 'Mecha de Contenção'],
      about: 'Túneis escorados, trilhos e um elevador que ainda desce até a galeria dos cristais.',
      floors: [['Galeria de cima', () => {
        const p = plan(50, 40, 'F');
        p.patch('l', 6, 20, 6, 6, 1).patch('k', 36, 8, 8, 5.4, 2).patch('l', 10, 34, 7, 3.6, 3).patch('l', 40, 31, 5.6, 5, 4).patch('l', 13, 7, 6, 4, 5);
        p.fill('l', 0, 18, 45, 4).fill('l', 23, 5, 4, 32).fill('l', 26, 6, 6, 3).fill('l', 14, 33, 10, 3).fill('l', 26, 29, 11, 3).trail('l', [14, 9, 18, 13, 17, 19], 3, 2).trail('k', [41, 11, 45, 15, 43, 20], 3, 1).room('aD', 38, 28, 6, 6).patch('o', 8, 35, 4, 2, 2, 'l').patch('t', 46, 20, 3, 3, 1, 'lkF').patch('t', 25, 37, 3, 2, 3, 'lF');
        p.room('iC', 1, 13, 7, 6).fill('l', 8, 15, 5, 3);
        p.put('trilhos 0 19 w20 | trilhos 20 19 w20 | trilhos 40 19 w4 | trilhos 24 5 r1 w14 | trilhos 24 21 r1 w15');
        p.rep(6, 6, 0, 'escora 9 18 r1 w4').rep(1, 0, 0, 'escora 43 18 r1 w4').rep(5, 0, 6, 'escora 23 8 w4').put('escora 18 33 r1 w3 | escora 30 29 r1 w3 | escora 34 29 r1 w3 | escora 28 6 r1 w3');
        p.door('elevador 40 30 | porta 5 18 | janela 2 18 w2 | automatica 38 30 r1 broken');
        p.put('mesa-computador 2 14 t0 | cadeira 2.5 15 r2 | planta 2 16 | beliche 6 14 | estante 4 14 w2 | cofre 2 17 r3 | lampada 4 16 | bandeira 3 17 t0 r2');
        p.put('vagonete 11 19.5 | vagonete 16.4 19.5 | vagonete 34.4 19.5 | vagonete 24.5 12 r1 | vagonete 24.5 28 a100 | sucata 2 23 | caixa 4 24 | caixa 5 24 t1 | barril 9 23 t1 | gerador 9 15 t2 | cabos 10 17.4 w3 | combustivel 7 22 w1.6 h1.6 t1 | pneus 3 25 | lanterna 11 21 | caixa-metal 1 21 t1');
        p.put('pedregulho 32 5 w3 h2 | pedregulho 40 6 | pedregulho 34 10 t1 | cristal-apagado 38 4 | cristal-apagado 39 10 | cristal-apagado 33 8 | cristal-eter 42 8 | cristal-eter 36 3 t1 | cristal-eter 30 11 | braco-robotico 36 7 | solda 37 11 | caixa-metal 31 9 t3 | explosao 41 9 | corpo 38 8 a40 t2');
        p.put('ossada 9 6 a20 | casulo 7 7 r1 | casulo 11 4 r1 | gosma 13 5 w3 h2 t1 | teia 16 4 | teia 7 5 | cogumelos 10 9 | cogumelos 17 8 | cogumelos 12 10 | corpo 14 8 a300 t1 | mochila 15 7 | acampamento 13 34 t1 | fogueira-apagada 16 34 | tronco 4 33 | pedra 12 32 | cogumelos 15 32 | ossada 11 36.4');
        p.put('caixa-metal 44 31 | caixa-metal 44 29 t1 | caixa 44 30 | pilha-caixas 39 34 | barril 37 28 t2 | painel-eletrico 42 29 | terminal 42 32 r1 | vagonete 31.6 30 | pedregulho 46 18 w3 h3 | pedregulho 45 21 t1 | pedra 44 19 | pedregulho 24 36 w3 h2 | pedra 26 35 | pedra 20 18 | pedra 30 21 t1 | pedra 23 23 | pneus 27 31 | emergencia 39 29 r1');
        p.light('4 15.5 3.5 quente .7 | 6 21 5 quente .5 | 20 20 4 quente .4 | 25 9 4 quente .4 | 25 24 4 quente .4 | 36 8 5 ciano .5 | 40 31 5 fria .6 | 32 30.5 4 quente .4 | 10 34 4 fria .35');
        return p.entry('0 20 Boca da mina | 41 32 Elevador');
      }], ['Galeria dos cristais', () => {
        const p = plan(50, 40, 'F');
        p.patch('k', 26, 18, 13, 9, 3).patch('k', 40, 31, 6, 5, 4).patch('k', 9, 10, 7, 6, 2).patch('k', 10, 31, 7, 5, 1).trail('k', [38, 28, 34, 24], 4, 1).trail('k', [15, 17, 11, 13], 3, 2).trail('k', [14, 20, 11, 27], 3, 3).trail('k', [32, 11, 38, 6, 45, 5], 3, 1).patch('k', 45, 6, 3.6, 3.6, 2).room('aD', 38, 28, 6, 6);
        p.patch('p', 22, 18, 6, 3.6, 2, 'k').patch('s', 33, 17, 3, 2.4, 1, 'k').patch('s', 45, 5, 1.8, 1.6, 4, 'k').patch('l', 10, 31, 4, 2.6, 1, 'k').patch('t', 6, 6, 3, 2, 3, 'kF');
        p.door('elevador 40 30 | automatica 38 30 r1 open');
        p.rep(2, 5, 0, 'cristal-eter 29 12').put('cristal-eter 35 14 w2 h2 | cristal-eter 31 19 t1 | cristal-eter 36 19 | cristal-eter 28 23 w2 h2 | cristal-eter 15 13 t1 | cristal-eter 19 22 | cristal-eter 25 11 w2 h2 t2 | cristal-eter 43 3 | cristal-eter 47 7 t1 | cristal-eter 4 10 | cristal-eter 7 14 t2 | cristal-apagado 20 12 | cristal-apagado 33 23 | cristal-apagado 27 21');
        p.put('portal 44 4 w3 h3 | pedregulho 18 10 w3 h2 | pedregulho 29 25 t1 | pedregulho 5 4 w3 h3 | pedregulho 8 6 | pedregulho 14 16 t1 | pedra 23 23 | pedra 35 22 | pedra 12 12 t1 | pedra 27 14 | cogumelos 16 17 | cogumelos 24 22 | cogumelos 36 11 | cogumelos 9 13 | cogumelos 32 15');
        p.put('beliche 6 29 | beliche 6 32 r2 t1 | fogueira 10 31 | tronco 9 33 | cadeira 12 31 r1 t4 | caixa 13 33 | caixa 14 33 t1 | caixa-metal 13 29 | mochila 8 34 | corpo 11 28.6 a80 t1 | corpo 14 31 a10 t2 | mesa 9 28 t0 | lanterna 10.4 29.4 | arma 9 30 a40 | sangue 13 30.6');
        p.put('mecha 9 8 a30 | gosma 4 8 | gosma 12 9 t1 w1.6 h1.6 | casulo 4 11 | casulo 13 7 | ossada 6 12 a40 | teia 3 7 | teia 14 5 | vagonete 24 25 a20 | solda 25.6 27 | caixa-metal 25 26 t3 | caixa-metal 37 31 | caixa 44 31 | barril 44 28 t2 | console 41 28.8 w2 x | emergencia 36 26');
        p.light('26 14 7 ciano .45 | 34 17 6 roxa .55 | 40 31 5 fria .55 | 10 31 5 quente .45 | 45 5 6 roxa .6 | 8 9 5 verde .4');
        return p.entry('41 32 Elevador');
      }, -1]]
    },
    {
      id: 'ninho', name: 'Ninho do Abismo', env: 'Subterrâneo e abismo', tag: 'Abismo', use: 'Chefe, terror', state: '', dark: 0.86, foes: ['Mutante Radioativo'],
      about: 'Casulos, teias e gosma em volta de um poço sem fundo. O Éter corre pelo chão como se fossem veias.',
      floors: [['Ninho', () => {
        const p = plan(30, 30, 'F');
        p.patch('k', 15, 14, 11.4, 10.6, 3).patch('k', 4, 6, 3, 3, 1).patch('k', 26, 24, 3, 3.4, 2).patch('k', 25, 4, 3.4, 2.6, 5).patch('k', 4, 23, 3, 3, 4).trail('k', [5, 7, 9, 10], 3, 1).trail('k', [25, 22, 21, 18], 3, 2).trail('k', [24, 5, 20, 8], 3, 1).trail('k', [5, 22, 9, 18], 3, 2).trail('k', [15, 29, 15, 24], 4, 1);
        [[15, 14, 11, 8, 6, 6], [15, 14, 20, 9, 25, 4], [15, 14, 22, 18, 26, 24], [15, 14, 9, 19, 4, 23], [15, 14, 14, 21, 15, 26]].forEach((v, i) => p.trail('s', v, 1.1, i + 1, 'k'));
        p.patch('s', 15, 14, 4.4, 4.2, 2, 'ks').patch('.', 15, 14, 3.1, 2.9, 2);
        p.put('casulo 5 4 | casulo 3 5 r3 | casulo 3 7 | casulo 25 26 | casulo 27 23 | casulo 24 2 | casulo 27 3 | casulo 3 21 | casulo 2 24 r3 | casulo 5 24 | casulo 8 5 a30 | casulo 21 5 a330 | casulo 7 15 | casulo 24 13 | casulo 24 16 a20 | casulo 11 23 a60 | casulo 18 22 a300');
        p.put('gosma 9 7 w3 h3 t0 | gosma 20 19 w3 h3 | gosma 6 11 w2 h2 t1 | gosma 22 10 t1 | gosma 10 20 w3 h2 | gosma 17 6 t1 | gosma 4 6 t2 w1.4 h1.4 | gosma 25 23.6 t2 w1.4 h1.4 | gosma 12 4 w2 h2');
        p.put('teia 6 7 w3 h3 | teia 22 6 w3 h3 | teia 7 18 w3 h3 | teia 23 20 w2 h2 | teia 13 25 w2 h2 | teia 16 2.6 w3 h2 | teia 1 5 | teia 26 21 | cipo 9 4 | cipo 19 4 t0 | cipo 5 13 w2 h2 | cipo 23 12 | cipo 18 21');
        p.put('cristal-eter 14 6 w2 h2 | cristal-eter 6 9 | cristal-eter 24 9 t1 | cristal-eter 9 18 | cristal-eter 23 19 t1 | cristal-eter 26 5 | cristal-eter 4 25 | cristal-apagado 11 8 | cristal-apagado 19 16 | pedregulho 10 16 w2 h2 t2 | pedregulho 19 10 t2 | pedregulho 12 7 t2 | pedra 17 19 t2 | pedra 21 14 t2 | pedra 9 13 t2 | cogumelos 14 8 | cogumelos 21 17 | cogumelos 8 12 | cogumelos 16 21 | cogumelos 20 7');
        p.put('ossada 9 11 a30 | ossada 18 17 a200 | ossada 16 23 a80 | ossada 5 22 | ossada 20 12 a120 | corpo 13 19 a50 t2 | corpo 25 20 a10 t1 | corpo 6 5 a280 | mochila 14 23 t1 | arma 13 21 a30 | mala 23 4 | sangue 14 20 | sangue 24 21 | bau 24 25 r2 | lanterna 15 25 r2');
        p.light('15 14 9 roxa .8 | 4 6 4 roxa .45 | 26 24 4 roxa .45 | 25 4 4 roxa .45 | 4 23 4 roxa .45 | 15 26 4 fria .4');
        return p.entry('15 28 Fenda de entrada');
      }]]
    },
    {
      id: 'nave', name: 'Corredor de Nave', env: 'Espaço e fora do cenário', tag: 'Espaço', use: 'Cerco, combate', dark: 0.5, back: 'stars', foes: ['Drone de Segurança', 'Mecha de Contenção'],
      about: 'Eclusa de um lado, sala de máquinas do outro e quatro comportas no meio do caminho.',
      floors: [['Convés', () => {
        const p = plan(50, 16);
        p.room('gB', 0, 5, 40, 6).room('fB', 0, 0, 10, 6).room('hB', 9, 0, 11, 6).room('eB', 19, 0, 11, 6).room('fB', 29, 0, 11, 6).room('fB', 0, 10, 10, 6).room('dB', 9, 10, 11, 6).room('aB', 19, 10, 11, 6).room('fB', 29, 10, 11, 6).room('fB', 39, 0, 11, 16);
        p.fill('B', 4, 5, 1, 6).fill('B', 9, 5, 1, 6).fill('B', 19, 5, 1, 6).fill('B', 29, 5, 1, 6).fill('f', 1, 6, 3, 4).fill('g', 42, 4, 5, 8).fill('.', 0, 0, 1, 2).fill('.', 0, 14, 1, 2).fill('B', 0, 0, 2, 2).fill('.', 0, 0, 1, 1).fill('B', 0, 14, 2, 2).fill('.', 0, 15, 1, 1);
        p.door('blindada 0 7 w2 | blindada 4 7 w2 open | blindada 9 7 w2 | blindada 19 7 w2 open | blindada 29 7 w2 | blindada 39 7 w2 locked | automatica 6 5 | automatica 14 5 | automatica 24 5 open | automatica 34 5 locked | automatica 6 10 | automatica 14 10 open | automatica 24 10 | automatica 34 10 | janela 12 0 w3 | janela 22 0 w3 | janela 32 0 w4 | janela 12 15 w3 | janela 2 10 w1 | janela 49 6 h1 w3');
        p.put('guarda-roupa 2 1 t1 | guarda-roupa 4 1 t1 | caixa-metal 7 1 | caixa-metal 8 1 t1 | arma 7 3 | banco 2 4 r2 | terminal 8 4 r1 | caixa-metal 2 12 t2 | caixa-metal 2 13 t2 | caixa 4 14 | caixa 5 14 t1 | barril 7 14 | barril 8 14 t2 | botijao 8 11 | botijao 8 12 t1 | estante 5 11 w1');
        p.put('beliche 10 1 | beliche 11.5 1 t1 | beliche 15 1 t2 | beliche 16.5 1 | mala 13 1 | guarda-roupa 17 4 r2 t1 | tapete 12.5 3 w3 h1.6 t1 | mochila 10 4 | cama-hospitalar 20 1 | cama-hospitalar 22 1 t1 | soro 21 1 | monitor 23 1 | estacao-medica 27 1 | remedios 26 1 | pia 28 3 r1 | mesa-cirurgica 25 3 r1 | biombo 20 4 w2 | console 30 1 w4 | console 35 1 w3 t1 | cadeira 31 2 r2 t3 | cadeira 36 2 r2 t3 | rack 38 1 | rack 38 2 r1 | holoprojetor 33 2.5');
        p.put('mesa 11 12 w3 t1 | mesa 15 12 w3 t1 | cadeira 11 11 t3 | cadeira 13 11 t3 | cadeira 15 11 t3 | cadeira 17 11 t3 | cadeira 11.5 13 r2 t3 | cadeira 16 13 r2 t3 | geladeira 10 14 r2 | fogao 11 14 r2 | pia 12 14 r2 | venda 18 14 r2 t1 | conteiner 20 11 r1 t1 | pilha-caixas 27 11 | caixa-metal 26 14 t3 | caixa-metal 25 14 t1 | caixa 28 14 | empilhadeira 21.5 13.5 r1 | sangue 26 12 | tanque 30 14 t1 w1 h1 | tanque 31 14 t1 | tanque 32 14 t1 | planta 34 14 | planta 35 14 | planta 36 14 | botijao 38 12 | botijao 38 13 t1 | tubulacao 30 11 w3 t1 | valvula 33 11');
        p.put('nucleo 43 6.5 w3 h3 | gerador 40 1 t2 | gerador 43 1 t2 | painel-eletrico 46 1 | painel-eletrico 47 1 | rack 48 1 | console 41 14 w4 r2 | console 45 14 w3 r2 t1 | cadeira 42 13 t3 | cadeira 46 13 t3 | tubulacao 47 4 r1 w4 | tubulacao 40 11.5 r1 w3 t1 | valvula 47 10 t1 | motor 41 4 | cabos 42 10.5 w4 | emergencia 48 13 | emergencia 1 9');
        p.light('2.5 8 3.5 vermelha .6 | 7 8 4 fria .6 | 14 8 5.5 fria .7 | 24 8 5.5 fria .7 | 34 8 5.5 fria .7 | 5 3 4 fria .55 | 14.5 3 4.5 quente .6 | 24.5 3 4.5 fria .75 | 34 3 4.5 ciano .5 | 5 13 4 fria .5 | 14.5 13 4.5 quente .65 | 24.5 13 4.5 fria .5 | 34 13 4.5 verde .5 | 42 12 4 fogo .5 | 46.5 3 4 fogo .5');
        return p.entry('1 8 Eclusa | 41 8 Sala de máquinas');
      }]]
    },
    {
      id: 'orbital', name: 'Plataforma Orbital', env: 'Espaço e fora do cenário', tag: 'Espaço', use: 'Combate, resgate', dark: 0.45, back: 'stars', foes: ['Drone de Segurança', 'Mecha de Contenção'],
      about: 'Um núcleo no centro, quatro docas e passarelas estreitas sobre o vazio. Um empurrão resolve o combate.',
      floors: [['Convés', () => {
        const p = plan(40, 40);
        p.octagon('g', 20, 20, 12, 17);
        p.octagon('.', 20, 20, 10, 14.4);
        p.fill('g', 19, 6, 2, 28).fill('g', 6, 19, 28, 2);
        p.octagon('fB', 20, 20, 6, 9);
        p.fill('f', 14, 0, 12, 8).fill('f', 14, 32, 12, 8).fill('f', 0, 13, 9, 14).fill('f', 31, 13, 9, 14).fill('.', 14, 0, 1, 1).fill('.', 25, 0, 1, 1).fill('.', 14, 39, 1, 1).fill('.', 25, 39, 1, 1);
        p.room('fB', 31, 13, 9, 8).fill('K', 0, 13, 1, 14).fill('H', 14, 7, 5, 1).fill('H', 21, 7, 5, 1).fill('H', 14, 32, 5, 1).fill('H', 21, 32, 5, 1);
        p.door('automatica 19 14 w2 | automatica 19 25 w2 | automatica 14 19 w2 | automatica 25 19 w2 | automatica 31 19 | blindada 35 20 locked | janela 17 14 | janela 22 14 | janela 34 13 w4 | janela 39 15 w3');
        p.put('nucleo 18.5 18.5 w3 h3 | console 17 16 w2 | console 21 16 w2 t1 | console 17 23 w2 r2 t2 | console 21 23 w2 r2 | terminal 15 18 r3 | terminal 15 21 r3 t1 | rack 24 17 r1 | rack 24 22 r1 | cadeira 17.5 17 r2 t3 | cadeira 21.5 22 t3 | cabos 16 20 w2 | cabos 22 20 w2 | emergencia 16 17 | emergencia 23 22');
        p.put('aeronave 17.4 0.6 r2 t1 | faixa-perigo 14 6 w4 | faixa-perigo 22 6 w4 | caixa-metal 15 1 | caixa-metal 15 2 t1 | combustivel 23.6 1.4 w1.6 h1.6 | tubulacao 24 3 r1 w3 t1 | emergencia 14 5 | emergencia 25 5 | aeronave 17.4 33.4 t2 | faixa-perigo 14 33 w3 | faixa-perigo 23 33 w3 | caixa 24 37 | caixa 23 38 t1 | pilha-caixas 14.6 36 | botijao 24 35 | botijao 25 35 t1 | emergencia 14 34 | emergencia 25 34');
        p.put('conteiner 1 14 r1 t1 | conteiner 1 17 r1 t3 | conteiner 1 24 r1 t0 | conteiner 5.4 24 r0 h3 t4 | guindaste 4 19 r1 | empilhadeira 6 16 | caixa-metal 6 14 t2 | caixa-metal 7 14 | caixa 5 17 | faixa-perigo 8 14 r1 w5 | faixa-perigo 8 21 r1 w5 | holofote 1 22 r3');
        p.put('console 33 14 w4 | cadeira 34 15 r2 t3 | tela 33 18 w3 r2 t2 | beliche 38 14 t2 | rack 32 14 | arquivo 32 18 | planta 38 19 | antena 37 22 | antena 34 23 | antena 37 25 | cabos 32 22 w3 | painel-eletrico 32 26 r3 | gerador 32 23.6 t2 | holofote 39 21 r1');
        p.put('emergencia 11 11 | emergencia 28 11 | emergencia 11 28 | emergencia 28 28 | caixa-metal 13 11 t1 | barricada 24 8 t1 | barricada 11 27 a40 | caixa-metal 27 27 t3 | drone-desligado 30 14.6 | camera 19 9 | camera 20 30 r2 | corpo 12 19.4 r1 t0 | sangue 13 20 | arma 10 20');
        p.light('20 20 7 ciano .7 | 20 4 6 fria .65 | 20 36 6 fria .65 | 4 20 6 quente .55 | 35 16.5 5 fria .7 | 35 24 5 vermelha .5 | 11 11 4 fria .4 | 29 11 4 fria .4 | 11 29 4 fria .4 | 29 29 4 fria .4');
        return p.entry('19 6 Doca norte | 20 33 Doca sul | 7 20 Pátio de carga');
      }]]
    },
    {
      id: 'floresta', name: 'Floresta com Riacho', env: 'Espaço e fora do cenário', tag: 'Fora do cenário', use: 'Exploração, emboscada', state: '', dark: 0.25, foes: ['Mutante Radioativo'],
      about: 'Trilha na mata fechada, um riacho raso, uma ponte de madeira e um acampamento na clareira.',
      floors: [['Mata', () => {
        const p = plan(40, 30, 'L');
        p.patch('n', 9, 19, 9, 7, 1).patch('n', 30, 11, 9, 8, 2).patch('n', 20, 14, 12, 6, 3).patch('n', 11, 6, 6, 4, 4).patch('n', 31, 24, 6, 4.4, 5).patch('n', 20, 24, 6, 5, 6).patch('n', 23, 4, 6, 5, 7);
        p.trail('n', [25, 0, 23, 6, 21, 15, 17, 23, 19, 29], 7, 1).trail('m', [25, 0, 23, 6, 21, 15, 17, 23, 19, 29], 5, 1, 'n').trail('o', [25, 0, 23, 6, 21, 15, 17, 23, 19, 29], 3.6, 1).trail('p', [25, 0, 23, 6, 21, 15, 17, 23, 19, 29], 1.3, 1);
        p.trail('l', [0, 20, 8, 19, 15, 14.5, 26, 14.5, 32, 12, 39, 9], 2.2, 4, 'nLm').trail('l', [30, 13, 31, 22], 1.6, 2, 'nLm').trail('l', [11, 17, 11, 8], 1.4, 5, 'nLm').fill('i', 16, 13, 9, 3).patch('l', 31, 23, 3, 2, 3, 'n');
        p.put('acampamento 28 21 a340 | acampamento 33 21 a20 t1 | fogueira 31 23 | tronco 30 25 | mochila 29 24 | mochila 34 24 t1 | caixa 34 25 t1 | tronco 13 20 a30 | arvore-seca 26 9 | pedregulho 12 5 | pedregulho 13 7 t1 | pedregulho 9 5 t1 | bau 11 6 | ossada 9 8 a200 | cogumelos 10 4 | cogumelos 15 5 t1 | bandeira 16.5 11.6');
        p.scatter(['arvore', 'arvore t1', 'arvore w3 h3', 'arvore t2', 'arvore-seca'], 26, 21, 'n').scatter(['arbusto', 'arbusto t1', 'arbusto t2', 'pedra', 'pedra t1', 'cogumelos', 'arbusto'], 34, 33, 'nm').scatter(['pedra', 'pedra t1'], 6, 8, 'o');
        return p.entry('0 20 Trilha oeste | 39 9 Trilha leste | 24 1 Nascente');
      }]]
    },
    {
      id: 'cripta', name: 'Cripta Antiga', env: 'Espaço e fora do cenário', tag: 'Fora do cenário', use: 'Exploração, terror', state: 'Abandonado', dark: 0.88, foes: ['Mutante Radioativo'],
      about: 'Um salão de pilares, tumbas lacradas e uma passagem secreta. Serve a qualquer mesa de fantasia.',
      floors: [['Salão', () => {
        const p = plan(30, 20, 'F');
        p.room('jD', 4, 2, 22, 14).room('jD', 0, 5, 5, 8).room('jD', 25, 5, 5, 8).room('jD', 12, 15, 6, 5).patch('t', 24, 13, 2, 2, 1, 'j').patch('t', 6, 4, 1.6, 1.6, 2, 'j').patch('n', 14, 18, 1.4, 1.4, 3, 'j');
        p.door('porta 14 15 w2 open | porta 14 19 w2 open | cela 4 8 w2 | secreta 25 8 | escada 14 3 down');
        p.rep(2, 4, 0, 'pilar 6.5 6 t1 | pilar 6.5 11 t1 | pilar 18.5 6 t1 | pilar 18.5 11 t1').put('tapete 14 7 w2 h8 t0 | estatua 9 3 t1 | estatua 19 3 t1');
        p.put('braseiro 12 3 | braseiro 17 3 | braseiro 11 14 | braseiro 18 14 | tocha 5 3 | tocha 24 3 | tocha 5 14 r2 | tocha 24 14 r2 | tumba 1 6 t1 | tumba 3 6 t1 | tumba 1 10 r2 t1 | tumba-aberta 2 10 t1 | tocha 2 6 | pilar-caido 20 12 a340 t1 | pedregulho 23 12 | pedra 21 13.4 | pedra 6 4 | pedra 24 11 | ossada 8 9 a20 | teia 23 3 | teia 4.8 12.6 | teia 0.8 5.8 | cogumelos 23 14 | cogumelos 7 4');
        p.put('bau 27 6 | bau 28 6 | cofre 28 7 r1 | estatua 27 9 r1 t3 | tocha 26 11 r2 | cronos 27 7 | arma 26 6 r1 | teia 28 11 w1.4 h1.4 | cipo 12.6 16 w1.6 h1.6 | pedra 16 18 | arbusto 13 18 t1');
        p.light('9 8.5 6 fogo .45 | 21 8.5 6 fogo .45 | 15 17.5 4 fria .5 | 2.5 9 4 fogo .4 | 27.5 9 3.5 quente .45');
        return p.entry('14 18 Porta de fora');
      }], ['Catacumba', () => {
        const p = plan(30, 20, 'F');
        p.room('jD', 11, 1, 8, 8).room('jD', 0, 0, 12, 8).room('jD', 18, 0, 12, 8).room('jD', 0, 11, 18, 9).room('jD', 17, 11, 13, 9).fill('D', 12, 8, 6, 5).fill('j', 13, 8, 4, 4).patch('o', 5, 17, 3, 1.6, 2, 'j').patch('t', 27, 6, 2, 1.6, 1, 'j').patch('s', 24, 15, 2.4, 1.8, 2, 'j');
        p.door('escada 14 3 up | porta 11 4 | cela 18 4 locked | porta 14 12 w2 | secreta 17 15');
        p.rep(5, 2, 0, 'tumba 1 1 t1 | tumba 1 5 r2 t1').put('ossada 6 3.4').put('tocha 6 1 x | braseiro 12 2 | braseiro 17 2 | braseiro 12 7 | braseiro 17 7 | teia 0.8 3 | teia 9 0.8 | corpo 9 3.6 a80 t0');
        p.put('tumba 19 1 t2 | tumba 21 1 t2 | tumba 23 1 t2 | tumba-aberta 25 1 t2 | tumba 19 5 r2 t2 | tumba-aberta 21 5 r2 t2 | pedregulho 26 5 w3 h2 | ossada 24 4 a40 | casulo 28 2 | gosma 23.4 5 w1.6 h1.6 t2 | teia 27 0.8 w2.4 h2.4');
        p.rep(3, 4, 0, 'pilar 3 13.4 t1 | pilar 3 17 t1').put('tumba 1 12 t1 | tumba 1 16 t1 | altar 13 17 t3 | braseiro 12 18 | braseiro 16 18 | estatua 14 14.4 t1 x | pedra 5 15 | ossada 9 15 a200 | mochila 7 18 t1 | corpo 8 13 a100 t1 | cogumelos 4 18 | cogumelos 2 14 | teia 0.8 18 w1.4 h1.4');
        p.put('portal 22.6 13.6 w3 h3 t2 | estatua 18 12 r3 t2 | estatua 27 12 r1 t2 | estatua 18 17 r3 t2 | estatua 27 17 r1 t2 | bau 23 18 r2 | bau 24 18 r2 | cronos 25 18 | cristal-eter 21 12 | cristal-eter 26 18 | cristal-eter 21 18');
        p.light('15 5 5 fogo .5 | 5.5 4 5 fogo .35 | 24 4 5 roxa .4 | 8 15.5 6 fogo .4 | 24 15.5 6 vermelha .65');
        return p.entry('15 6 Escada');
      }, -1]]
    }
  );
})();
