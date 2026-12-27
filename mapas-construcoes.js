/* =====================================================================
   VORTEX | mapas-construcoes.js
   Construções desenhadas à mão. Aparecem em Salvos, no bloco Exemplos, junto com os
   mapas de mapas-prontos.js. Só é baixado quando alguém abre a aba Mapas. Como se escreve
   um andar está explicado em mapas-prancheta.js.
   Fora das paredes fica vazio: ao encaixar num mapa aberto, só o que está
   desenhado cobre o chão.
   Cada construção: { id, name, env: ambiente, use: tipos de cena, state: estado, dark:
   escuridão, back: fundo, words: outras palavras para a Busca, about, floors: [[nome,
   desenho, nível]] }. Nível -1 fica embaixo da entrada.
   ===================================================================== */
(function () {
  'use strict';

  const { plan, hull, EXAMPLES } = window.VORTEX_MAPAS_PRONTOS;

  EXAMPLES.push(
    {
      id: 'laboratorio', name: 'Laboratório', env: 'Cidade', use: 'Infiltração, terror', dark: 0.55, words: 'pesquisa cientista experimento tanque empresa',
      about: 'Recepção, bancadas, enfermaria, servidores e doca. Embaixo ficam os tanques, a contenção e o núcleo.',
      floors: [['Térreo', () => {
        const p = plan(40, 30);
        p.room('dA', 0, 0, 40, 30).room('eA', 0, 0, 20, 13, 'Bancadas').room('gB', 19, 0, 10, 13, 'Servidores').room('eA', 28, 0, 12, 13, 'Enfermaria').room('hA', 0, 16, 14, 8, 'Escritórios').room('dA', 0, 23, 14, 7, 'Vestiário').room('aA', 26, 16, 14, 14, 'Doca de carga').fill('G', 14, 16, 12, 1).name('Recepção', 14, 17, 12, 12).name('Corredor', 1, 13, 38, 3);
        p.door('automatica 19 29 w2 | automatica 19 16 w2 | automatica 9 12 | blindada 23 12 locked | automatica 33 12 w2 | porta 6 16 | porta 13 26 | automatica 32 16 w2 | garagem 31 29 w4 | janela 3 0 w4 | janela 11 0 w4 | janela 30 0 w3 | janela 35 0 w3 | janela 15 29 w3 | janela 22 29 w3 | janela 0 19 w2 | janela 0 5 w3 | elevador 1 13 | escada 37 13 down');
        p.put('reagentes 1 1 w3 | amostras 4 1 | centrifuga 5 1 | centrifuga 6 1 t1 | microscopio 8 1 | microscopio 9 1 | lavatorio 18 1 | botijao 17 1 | botijao 16 1 t1 | bancada 3 4 w5 | bancada 10 4 w5 | bancada 3 8 w5 | bancada 10 8 w5 | cadeira 4 5 r2 t3 | cadeira 6.5 5 r2 t3 | cadeira 11 5 r2 t3 | cadeira 13 5 r2 t3 | cadeira 5 9 r2 t3 | cadeira 12 9 r2 t3 | braco-robotico 16.5 7 | estante 1 11 w4 r2 | tanque 18 5 | tanque 18 6 t1 | arquivo 12 11 r2 | arquivo 13 11 r2 | planta 18 11');
        p.put('rack 20 2 w6 | rack 20 5 w6 | rack 20 8 w6 | painel-eletrico 27 1 | terminal 27 3 r1 | cabos 21 6 w4 | cabos 21 9 w4 | console 24 11 w3 r2 | cadeira 25 10 t3');
        p.put('cama-hospitalar 29 1 | soro 30 1 | biombo 31 1 r1 w2 | cama-hospitalar 32 1 t1 | monitor 33 1 | biombo 34 1 r1 w2 | cama-hospitalar 35 1 t2 | soro 36 1 | remedios 38 1 | estacao-medica 38 4 r1 | mesa-cirurgica 30 6 | soro 31 6 | tomografo 35 7 | pia 29 11 r2 | remedios 30 11 r2 | cadeira-rodas 38 11 r1 | planta 29 9');
        p.put('mesa-computador 2 18 t2 | cadeira 2.5 19 r2 t3 | mesa-computador 5 18 t2 | cadeira 5.5 19 r2 t3 | mesa-computador 9 18 t2 | cadeira 9.5 19 r2 t3 | arquivo 1 22 r2 | arquivo 2 22 r2 | estante 4 22 w3 r2 | mesa-computador 9 21 r2 t2 | cadeira 9.5 20 t3 | planta 12 22 | impressora 12 17 | guarda-roupa 1 24 t1 | guarda-roupa 3 24 t1 | guarda-roupa 5 24 t1 | guarda-roupa 7 24 t1 | banco 2 26 | banco 5 26 | pia 1 28 r2 | pia 2 28 r2 | lavatorio 4 28 | biombo 6 28 w2 | venda 12 28 r2 t1 | bebedouro 11 24');
        p.put('balcao 17 20 w6 t2 | cadeira 18 19 t3 | cadeira 21 19 t3 | tapete 17 24 w6 h4 t1 | holoprojetor 19 23 | sofa 14 21 w3 r3 t2 | sofa 25 21 w3 r1 t2 | planta 14 17 | planta 25 17 | planta 14 28 | planta 25 28 | tela 15 17 w3 | van 28 21 r2 | pilha-caixas 36 17 | pilha-caixas 36 19 | caixa-metal 35 17 | caixa 38 20 t1 | empilhadeira 34 23 r1 | botijao 27 17 | botijao 28 17 t1 | barril-toxico 38 27 | barril-toxico 38 26 | bancada 38 23 r1 | banco 15 13 | banco 25 13 | planta 5 13 | camera 36 15 r2');
        p.light('5 5 5.5 fria .8 | 14 5 5.5 fria .8 | 9.5 9.5 5 fria .6 | 23 6 5 ciano .5 | 32 5 5 fria .85 | 36 8 5 fria .75 | 5 14.5 5 fria .65 | 13 14.5 5 fria .65 | 21 14.5 5 fria .65 | 29 14.5 5 fria .65 | 35.5 14.5 5 fria .65 | 6.5 19.5 5.5 quente .7 | 6.5 26 5 fria .6 | 20 20 5.5 fria .8 | 20 26 5.5 fria .8 | 32.5 21 6 fria .65 | 34 26 5 fogo .45');
        return p.entry('19 28 Recepção | 32 28 Doca');
      }], ['Subsolo', () => {
        const p = plan(40, 30);
        p.room('fB', 0, 0, 40, 30).room('fB', 0, 0, 15, 13, 'Contenção').room('eB', 14, 0, 14, 13, 'Tanques').room('eB', 27, 0, 13, 13, 'Criogenia').room('hB', 0, 16, 14, 14, 'Observação').room('gB', 13, 16, 15, 14, 'Núcleo').room('fA', 27, 16, 13, 14, 'Máquinas').name('Corredor', 1, 13, 38, 3);
        p.fill('B', 5, 1, 1, 5).fill('B', 10, 1, 1, 5).fill('G', 1, 6, 13, 1).fill('g', 19, 6, 6, 5).fill('r', 20, 7, 4, 3).fill('f', 17, 19, 7, 7);
        p.door('blindada 7 12 locked | cela 3 6 locked | cela 8 6 open | cela 12 6 locked | automatica 20 12 w2 | automatica 33 12 | porta 7 16 | blindada 19 16 w2 | porta 32 16 | janela 13 21 w3 | elevador 1 13 | escada 37 13 up');
        p.put('beliche 1 1 t2 | lavatorio 4 1 | contencao 7 2 w2 h2 | sangue 7 5 | gosma 11.5 1.5 w2 h2 | casulo 13 4 | console 2 8 w4 | cadeira 3 9 r2 t3 | rack 1 11 w2 r2 | terminal 13 8 r1 t1 | arma 10 9 | caixa-metal 12 11 | caixa-metal 13 11 t1');
        p.put('tanque 15 1 w2 h2 | tanque 18 1 w2 h2 t1 | tanque 22 1 w2 h2 | tanque 25 1 w2 h2 t2 | tanque-quebrado 15 5 | reagentes 15 11 w3 r2 | console 23 11 w3 r2 | cadeira 24 10 t3 | barril-toxico 26 5 | barril-toxico 26 6 | tubulacao 15 8 r1 w2 t2 | valvula 15 10');
        p.put('criogenica 28 1 | criogenica 30 1 | criogenica 32 1 | criogenica 34 1 | criogenica 36 1 | criogenica 38 1 | criogenica 28 7 r2 | criogenica 30 7 r2 | criogenica 36 7 r2 | criogenica 38 7 r2 | console 34 11 w4 r2 | cadeira 35.5 10 t3 | botijao 28 11 | botijao 29 11 t2 | tubulacao 28 3.5 w10 t1');
        p.put('console 1 17 w5 | cadeira 2 18 r2 t3 | cadeira 4 18 r2 t3 | tela 8 17 w4 | mesa-reuniao 3 21 w5 h2 | cadeira 4 20 t3 | cadeira 6 20 t3 | cadeira 4 23 r2 t3 | cadeira 6 23 r2 t3 | arquivo 1 28 r2 | arquivo 2 28 r2 | cofre 3 28 r2 | estante 5 28 w4 r2 | planta 12 28 | sofa 1 25 w2 r3 t3 | terminal 12 20 r1 | poltrona 12 25 r1 t3');
        p.put('nucleo 19 21 w3 h3 t2 | console 15 28 w4 r2 | console 22 28 w4 r2 t1 | cadeira 16 27 t3 | cadeira 24 27 t3 | emergencia 14 17 | emergencia 26 17 | tubulacao 14 20 r1 w5 | tubulacao 26 20 r1 w5 | cabos 16.5 25 w3 | cabos 21.5 25 w3 | rack 14 26 r3 | rack 26 26 r1');
        p.put('gerador 28 18 | gerador 30.5 18 t2 | gerador 35 18 | painel-eletrico 38 20 r1 | painel-eletrico 38 21 r1 | tubulacao 28 22 w7 | valvula 35 22 | combustivel 36 25 | botijao 28 28 | botijao 29 28 t1 | motor 30 25 | motor 31.5 25.5 r1 | bancada 31 28 w4 r2 | barril 38 28 | caixa 28 24 | banco 12 15 r2 | emergencia 24 13');
        p.light('3 3.5 3 fria .5 | 8 3 3 verde .55 | 12 3 3 roxa .55 | 7 9 5 fria .65 | 21.5 3 6 ciano .6 | 22 8.5 4 verde .7 | 33 3 6 ciano .65 | 33 9 5 fria .6 | 6 14.5 5 fria .5 | 14 14.5 5 fria .5 | 22 14.5 5 fria .5 | 30 14.5 5 fria .5 | 35.5 14.5 4 fria .5 | 6 20 6 fria .65 | 6 26 5 quente .5 | 20.5 22.5 7 roxa .75 | 33 20 5.5 fogo .55 | 33 26 5 fria .5');
        return p;
      }, -1]]
    },
    {
      id: 'clinica', name: 'Clínica', env: 'Cidade', use: 'Conversa, resgate', dark: 0.6, words: 'médico cirurgia implante cyberware prótese',
      about: 'Uma sala de espera honesta na frente e uma cirurgia de implantes atrás.',
      floors: [['Térreo', () => {
        const p = plan(20, 15);
        p.room('dC', 0, 0, 20, 15).room('aC', 0, 0, 9, 9, 'Estoque').room('eC', 8, 0, 12, 9, 'Cirurgia').room('iC', 0, 8, 9, 7, 'Espera').room('hC', 12, 8, 8, 7, 'Quarto dos fundos');
        p.door('porta 3 14 | porta 8 11 | automatica 10 8 | porta 5 8 locked | porta 12 11 | porta 10 14 | secreta 8 4 | janela 5 14 w2 | janela 12 0 w3 | janela 19 10 w2');
        p.put('televisao 2 9 | cadeira 1 11 r3 t2 | cadeira 1 12 r3 t2 | cadeira 1 13 r3 t2 | mesa-computador 5 10 t1 | cadeira 5.5 11 r2 | planta 7 9 | venda 7 13 r2');
        p.put('cadeira-implante 11 3 | braco-robotico 13 3 | mesa-cirurgica 16 3 | monitor 15 3 | soro 17 3 | estacao-medica 17 1 | remedios 9 1 | reagentes 10 1 w2 | pia 18 7 r2 | lavatorio 17 7 | reagentes 13 7 w3 r2 | sangue 16 5 | biombo 14.5 1 r1 w2 t1 | tanque 9 6 t1 | tanque 9 7');
        p.put('estante 1 1 w3 | estante 5 1 w3 | remedios 1 3 r3 | cofre 1 4 r3 | pilha-caixas 3 3.5 | caixa 1 6 t1 | caixa 1 7 | caixa 2 7 t1 | caixa-metal 6 6 | caixa-metal 7 6 t1 | botijao 7 7 | botijao 6 7 t1');
        p.put('cama 17 9 w2 h2 t1 | guarda-roupa 13 13 r2 | mesa-computador 13 9 t1 | cadeira 13.5 10 r2 t1 | tapete 14.5 11 w2.5 h1.8 t3 | mala 16 13 t1 | arma 18 13 | caixa 9 9 | lixeira 11 13');
        p.light('4.5 11.5 5 quente .75 | 13.5 4 6 fria .9 | 4.5 4.5 4.5 quente .5 | 10.5 11.5 3.5 fria .5 | 15.5 11.5 4.5 rosa .55');
        return p.entry('3 13 Porta da frente | 10 13 Porta dos fundos');
      }]]
    },
    {
      id: 'posto', name: 'Posto de segurança', env: 'Zona externa', use: 'Cerco, infiltração', dark: 0.5, words: 'guarda polícia fronteira vigia',
      about: 'Guarita, sala de monitores, arsenal e celas. Alojamento e terraço com antena no andar de cima.',
      floors: [['Térreo', () => {
        const p = plan(30, 24);
        p.room('aA', 0, 0, 30, 24).room('fA', 0, 0, 12, 9, 'Monitores').room('fB', 11, 0, 9, 9, 'Arsenal').room('aA', 19, 0, 11, 15, 'Celas').room('dA', 0, 12, 10, 7, 'Interrogatório').room('dA', 0, 18, 10, 6, 'Vestiário').room('dA', 9, 12, 11, 12, 'Guarita').room('aA', 19, 14, 11, 10, 'Garagem').name('Corredor', 1, 9, 18, 3);
        p.fill('I', 24, 1, 1, 13).fill('A', 25, 4, 4, 1).fill('A', 25, 9, 4, 1);
        p.door('automatica 14 23 w2 | automatica 14 12 w2 | porta 6 8 locked | blindada 15 8 locked | porta 19 10 | cela 24 2 | cela 24 6 locked | cela 24 11 open | porta 5 12 | porta 9 20 | porta 19 17 | garagem 23 23 w4 | janela 2 0 w3 | janela 7 0 w3 | janela 10 23 w3 | janela 17 23 w2 | janela 0 20 w2 | janela 3 12 w1 | escada 17 9 up');
        p.put('console 1 1 w5 | console 6 1 w5 t2 | cadeira 2 2 r2 t3 | cadeira 5 2 r2 t3 | cadeira 8 2 r2 t3 | holoprojetor 4 4 | rack 1 7 w3 r2 | arquivo 9 7 r2 | arquivo 10 7 r2 | tela 1 4 w2 r3 | bebedouro 10 4 r1');
        p.put('caixa-metal 12 1 | caixa-metal 13 1 t1 | caixa-metal 14 1 t2 | cofre 18 1 r1 | arma 12 4 r1 | arma 12 6 r1 | mesa 14 4 w3 t3 | arma 15 3.9 | caixa-metal 18 5 t1 | caixa-metal 18 6 | caixa-metal 18 7 t2 | estante 12 7 w2 r2 t1');
        p.put('mesa 20 3 w1 t3 | cadeira 21 3 r1 t3 | banco 20 7 r3 | camera 22 1 | beliche 28 1 | lavatorio 25 1 | beliche 28 5 t2 | lavatorio 25 8 | sangue 26 6 | beliche 28 10 t1 | lavatorio 25 13 | mochila 26 12');
        p.put('mesa 4 15 w2 t3 | cadeira 4.5 14 t3 | cadeira 4.5 16 r2 t3 | tela 1 17 w3 r2 | camera 8 13 | lampada 5 13 t1 | guarda-roupa 1 19 t1 | guarda-roupa 3 19 t1 | guarda-roupa 5 19 t1 | banco 3 21 | pia 1 22 r2 | pia 2 22 r2 | lavatorio 7 22 | biombo 5 22 w2');
        p.put('balcao 11 16 w4 t2 | cadeira 12 15 t3 | catraca 15 16 | catraca 17 16 | terminal 10 16 r3 | sofa 10 18 w2 r3 t3 | planta 10 22 | planta 18 22 | planta 18 13 | tapete 13 18 w4 h4 t1 | van 21 17 r2 t2 | carro 25 18 r2 t0 | pneus 28 15 | bancada 20 15 w3 | combustivel 27 21 w1.5 h1.5 | cone 24 21');
        p.light('6 3.5 5.5 ciano .7 | 15.5 4 4.5 fria .75 | 21.5 7 4 fria .55 | 26.5 2.5 3 fria .4 | 26.5 6.5 3 fria .4 | 26.5 11.5 3 fria .4 | 5 10.5 4.5 fria .6 | 13 10.5 4.5 fria .6 | 5 15 4 quente .8 | 5 20.5 4 fria .6 | 14.5 15 5 fria .75 | 14.5 20 5 fria .75 | 24.5 18.5 5.5 fria .65');
        return p.entry('14 22 Entrada | 24 22 Garagem');
      }], ['Alojamento', () => {
        const p = plan(30, 24);
        p.room('hA', 0, 0, 20, 24).room('hA', 0, 0, 12, 9, 'Comando').room('dA', 11, 0, 9, 9, 'Refeitório').room('iA', 0, 12, 20, 12, 'Alojamento').name('Corredor', 1, 9, 18, 3).room('aH', 19, 0, 11, 24, 'Terraço').fill('A', 19, 0, 1, 24);
        p.door('porta 5 8 | automatica 15 8 | porta 6 12 | porta 19 10 | janela 2 0 w3 | janela 7 0 w3 | janela 13 0 w4 | janela 3 23 w3 | janela 12 23 w3 | janela 0 16 w3 | janela 0 4 w2 | escada 17 9 down');
        p.put('mesa-reuniao 3 3 w5 h2 | cadeira 4 2 t3 | cadeira 6 2 t3 | cadeira 4 5 r2 t3 | cadeira 6 5 r2 t3 | cadeira 2 3.5 r3 t3 | tela 3 1 w5 | cofre 1 1 | arquivo 10 1 | arquivo 10 2 r1 | bandeira 9 7 t1 | planta 1 7 | mesa-redonda 13 4 t2 | cadeira 12 4.5 r3 | cadeira 15 4.5 r1 | geladeira 12 1 | fogao 13 1 | pia 14 1 | venda 18 1 r1 t1 | televisao 16 1 | banqueta 17 5 | banqueta 17 6.5');
        p.put('beliche 1 13 | beliche 3 13 t1 | beliche 9 13 | beliche 11 13 t1 | beliche 13 13 t2 | beliche 15 13 | beliche 1 21 r2 t1 | beliche 5 21 r2 | beliche 7 21 r2 t2 | beliche 9 21 r2 | beliche 15 21 r2 t1 | guarda-roupa 17 13 t1 | guarda-roupa 17 22 r2 t1 | sinuca 7 17 | sofa 13 17 w3 r3 t3 | televisao 17 18 r1 | tapete 13.5 17 w3 h3 t2 | mochila 2 18 | mala 4 16 t2');
        p.put('antena 26 2 | antena 26 5 | gerador 21 2 t2 | cabos 23 3 w3 | holofote 28 21 r2 | holofote 21 22 r2 | sacos-areia 22 19 w4 | caixa-metal 27 12 | caixa-metal 27 13 t1 | cadeira 22 14 t4 | cadeira 24 14 t4 | mesa-redonda 22 15.5 w1.5 h1.5 | tubulacao 28 8 r1 w3 t1 | lixeira 21 12');
        p.light('5.5 4 5.5 fria .7 | 15.5 4 5 quente .75 | 5 10.5 4.5 fria .5 | 13 10.5 4.5 fria .5 | 5 17 6 quente .6 | 14 18 6 quente .6 | 24 10 6 fria .5');
        return p;
      }]]
    },
    {
      id: 'nave-carga', name: 'Nave de carga', env: 'Espaço', use: 'Combate, fuga', dark: 0.5, back: 'stars', words: 'cargueiro espaçonave transporte tripulação',
      about: 'Porão com rampa, máquinas e eclusa embaixo. Ponte de comando, cabines e refeitório em cima.',
      floors: [['Porão', () => {
        const p = hull(plan(50, 24), 'gB');
        p.fill('B', 12, 1, 1, 22).fill('B', 36, 1, 1, 22).fill('B', 12, 6, 9, 1).fill('B', 20, 1, 1, 6).fill('B', 37, 9, 10, 1).fill('B', 37, 14, 10, 1).each(1, 2, 11, 20, (x, y) => { if (p.at(x, y) === 'g') p.fill('f', x, y, 1, 1); }).each(13, 1, 7, 5, (x, y) => { if (p.at(x, y) === 'g') p.fill('f', x, y, 1, 1); }).each(13, 1, 23, 21, (x, y) => { if (p.at(x, y) === 'g') p.fill('a', x, y, 1, 1); });
        p.name('Máquinas', 1, 4, 11, 16).name('Eclusa', 13, 2, 7, 4).name('Porão de carga', 13, 7, 23, 14).name('Proa', 37, 10, 9, 4);
        p.door('automatica 12 11 w2 | blindada 16 1 w2 locked | blindada 16 6 w2 | garagem 22 22 w6 | automatica 36 11 w2 | porta 41 9 | porta 41 14 | escada 14 10 r1 up');
        p.put('nucleo 3 10 w4 h4 | gerador 3 4 t2 | gerador 6 4 t2 | gerador 3 18 t2 | gerador 6 18 t2 | painel-eletrico 11 5 r1 | painel-eletrico 11 6 r1 | tubulacao 9 4 r1 w3 t1 | tubulacao 9 17 r1 w3 | console 11 8 w3 r1 t1 | terminal 11 15 r1 | valvula 9 8 | valvula 9 15 t1 | cabos 7 8 w3 | motor 2 8 | motor 2 15');
        p.put('conteiner 22 3 r1 t4 | conteiner 27 3 r1 t0 | pilha-caixas 33 2 | pilha-caixas 33 4.5 | guarda-roupa 13 2 t1 | botijao 19 2 | botijao 19 3 t1 | banco 13 4 r3 | emergencia 18 2 | conteiner 17 8 r1 | conteiner 22 8 r1 t1 | conteiner 27 8 r1 t3 | conteiner 32 8 t2 | conteiner 32 13 t4 | conteiner 22 11 r1 t2 | conteiner 17 11 r1 t0 | pilha-caixas 28 11 | pilha-caixas 28 14 | caixa-metal 30 11 | caixa-metal 30 12 t1 | caixa 27 16 | caixa 18 14 t1 | empilhadeira 22 15 r1 | empilhadeira 17 18 | barril 34 20 | barril 33 20 t1 | barril 34 19 t2 | pilha-caixas 14 19 | holofote 20 21 r2 | holofote 29 21 r2');
        p.put('caixa-metal 38 7 t1 | caixa-metal 39 7 | arma 40 8 | cofre 38 8 r3 | tanque 38 15 t1 | tanque 39 15 t1 | tubulacao 40 16 w3 t1 | botijao 43 15 | camera 37 10 | banco 44 10');
        p.light('5 12 7 ciano .6 | 6 5 4 fogo .5 | 6 19 4 fogo .5 | 16.5 3.5 4 vermelha .6 | 19 10 6 fria .6 | 28 10 6 fria .6 | 24 17.5 7 fria .7 | 41 11.5 5 fria .6 | 40 7.5 3.5 quente .5 | 40 16 3.5 verde .5');
        return p.entry('24 21 Rampa | 16 2 Eclusa');
      }], ['Convés', () => {
        const p = hull(plan(50, 24), 'hB');
        p.fill('B', 12, 1, 1, 22).fill('B', 36, 1, 1, 22).fill('B', 12, 9, 25, 1).fill('B', 12, 14, 25, 1).fill('B', 20, 1, 1, 9).fill('B', 28, 1, 1, 9).fill('B', 20, 14, 1, 9).fill('B', 28, 14, 1, 9);
        const coat = (ch, x, y, w, h) => p.each(x, y, w, h, (a, b) => { if (p.at(a, b) === 'h') p.fill(ch, a, b, 1, 1); });
        coat('f', 1, 1, 11, 22); coat('g', 13, 10, 23, 4); coat('e', 21, 1, 7, 8); coat('d', 13, 15, 7, 7); coat('f', 21, 15, 7, 7); coat('f', 37, 5, 12, 14);
        p.name('Suporte de vida', 1, 4, 11, 16).name('Cabine A', 13, 2, 7, 7).name('Enfermaria', 21, 2, 7, 7).name('Cabine B', 29, 2, 7, 7).name('Refeitório', 13, 15, 7, 7).name('Oficina', 21, 15, 7, 7).name('Cápsulas', 29, 15, 7, 7).name('Ponte de comando', 37, 9, 11, 6).name('Corredor', 13, 10, 23, 4);
        p.door('automatica 12 11 w2 | automatica 17 9 | automatica 24 9 | automatica 32 9 | automatica 17 14 | automatica 24 14 | automatica 32 14 | blindada 36 11 w2 | janela 15 1 w3 | janela 23 1 w3 | janela 31 1 w3 | janela 15 22 w3 | janela 31 22 w3 | escada 14 10 r1 down');
        p.put('tanque 2 4 w2 h2 t1 | tanque 5 4 w2 h2 t1 | tanque 8 4 w2 h2 t1 | botijao 11 4 | botijao 11 5 t1 | planta 3 8 | planta 4 8 | planta 5 8 | planta 6 8 | planta 7 8 | tubulacao 2 7 w8 t1 | combustivel 3 17 w2 h2 | combustivel 6 17 w2 h2 t1 | gerador 9 17 t2 | console 11 14 w3 r1 | bancada 3 12 w4 | rack 5 21 w3 r2');
        p.put('beliche 13 2 | beliche 15 2 t1 | guarda-roupa 18 2 t1 | mesa 19 6 r1 w2 t3 | cadeira 18 6.5 r3 t3 | mochila 13 5 | tapete 14.5 5 w3 h2 t1 | cama-hospitalar 21 2 | soro 22 2 | cama-hospitalar 24 2 t1 | monitor 25 2 | remedios 27 2 | estacao-medica 27 4 r1 | mesa-cirurgica 22 6 r1 | cama 33 2 w2 h2 t1 | guarda-roupa 29 2 t0 | mesa-computador 29 5 r3 t1 | cofre 35 5 r1 | cadeira 30 5.5 r1 t1 | tapete 31 5 w3 h2.5 t0 | planta 35 8');
        p.put('mesa 14 17 w4 t2 | cadeira 14 16 t3 | cadeira 16 16 t3 | cadeira 14 18 r2 t3 | cadeira 16 18 r2 t3 | geladeira 13 21 r2 | fogao 14 21 r2 | pia 15 21 r2 | venda 19 21 r2 t1 | televisao 19 17 r1 | bancada 21 21 w4 r2 | solda 22 17 | drone-desligado 25 17 | caixa-metal 27 21 | caixa-metal 27 20 t1 | motor 26 18 | braco-robotico 21 18 | capsula-dormir 29 15 | capsula-dormir 30.5 15 | capsula-dormir 34 15 | capsula-dormir 35 15 | capsula-dormir 29 20 r2 | capsula-dormir 30.5 20 r2 | capsula-dormir 33 20 r2 | capsula-dormir 35 20 r2');
        p.put('console 47 10 w4 r1 | console 43 7 w3 | console 43 16 w3 r2 | cadeira 46 11 r3 t0 | cadeira 46 12.5 r3 t0 | cadeira 44 8 r2 t3 | cadeira 44 15 t3 | holoprojetor 40 11 | rack 37 7 r3 | rack 37 8 r3 | rack 37 15 r3 | rack 37 16 r3 | tela 41 6 w2 t2 | poltrona 43 11.5 r3 t0');
        p.light('5 6 5 verde .5 | 6 13 5 fria .5 | 6 18 5 fogo .4 | 16.5 5 4.5 quente .6 | 24.5 5 4.5 fria .8 | 32.5 5 4.5 quente .65 | 18 12 5 fria .6 | 25 12 5 fria .6 | 32 12 5 fria .6 | 16.5 18 4.5 quente .7 | 24.5 18 4.5 fria .65 | 32.5 18 4.5 ciano .55 | 41 12 6 ciano .7 | 45 12 4 fria .5');
        return p;
      }]]
    },
    {
      id: 'bunker', name: 'Bunker', env: 'Subterrâneo', use: 'Cerco, exploração', dark: 0.6, words: 'abrigo sobrevivência subterrâneo',
      about: 'Porta blindada, posto de guarda e rádio na entrada. Dormitório, gerador e refeitório embaixo.',
      floors: [['Entrada', () => {
        const p = plan(30, 24);
        p.room('aA', 0, 7, 8, 10, 'Antecâmara').room('aA', 7, 0, 23, 24).room('aA', 7, 0, 12, 10, 'Posto de guarda').room('fA', 18, 0, 12, 10, 'Rádio').room('aA', 7, 13, 15, 11, 'Depósito').room('fA', 21, 13, 9, 11, 'Arsenal').name('Corredor', 8, 10, 21, 3).fill('g', 1, 11, 6, 2);
        p.door('blindada 0 11 w2 locked | blindada 7 11 w2 | porta 12 9 | porta 23 9 | automatica 14 13 w2 | blindada 25 13 locked | cela 7 5 h1 | escada 27 10 down');
        p.put('sacos-areia 2 9 w2 | sacos-areia 2 14 w2 | emergencia 6 8 | emergencia 6 15 | camera 1 8 | barricada 4 9 r1 | mesa-computador 8 1 t2 | cadeira 8.5 2 r2 t3 | console 12 1 w4 t1 | cadeira 13 2 r2 t3 | guarda-roupa 16 8 r2 t1 | caixa-metal 8 8 | caixa-metal 9 8 t1 | arma 10 6 | mesa-redonda 14 5 w1.5 h1.5 t3 | banqueta 13 5 | banqueta 15.5 5.2 | bebedouro 17 1');
        p.put('console 19 1 w5 | cadeira 20 2 r2 t3 | cadeira 22 2 r2 t3 | rack 28 1 | rack 28 2 r1 | rack 28 3 r1 | antena 25 4 | cabos 22 5 w3 | tela 19 4 w2 r3 t2 | arquivo 19 8 r2 | arquivo 20 8 r2 | holoprojetor 21 5.5 | painel-eletrico 27 1');
        p.put('estante 8 14 w3 t1 | estante 8 17 w4 t1 | estante 8 20 w4 t1 | pilha-caixas 18 14 | pilha-caixas 18 17 | pilha-caixas 15 21 | caixa 20 16 | caixa 20 17 t1 | barril 8 22 t1 | barril 9 22 t1 | barril 10 22 t3 | caixa 13 22 | geladeira 20 22 r2 | geladeira 19 22 r2');
        p.put('caixa-metal 22 14 | caixa-metal 22 15 t1 | caixa-metal 22 16 t2 | cofre 28 14 r1 | mesa 24 18 w3 t3 | arma 25 17.9 | arma 28 17 r1 | arma 28 19 r1 | caixa-metal 22 22 t1 | caixa-metal 23 22 | caixa-metal 27 22 t2 | caixa-metal 28 22 t1 | mecha 24 19.5');
        p.light('4 12 4.5 vermelha .55 | 12.5 4.5 5 fria .7 | 24 4.5 5 ciano .6 | 12 11.5 4.5 fria .55 | 20 11.5 4.5 fria .55 | 26 11.5 4 fria .5 | 14 18.5 6 fria .55 | 25 18.5 5 fria .65');
        return p.entry('1 11 Porta blindada');
      }], ['Abrigo', () => {
        const p = plan(30, 24);
        p.room('aA', 0, 0, 30, 24).room('hA', 0, 0, 16, 10, 'Dormitório').room('hA', 15, 0, 15, 10, 'Comando').room('fA', 0, 13, 11, 11, 'Gerador').room('dA', 10, 13, 11, 11, 'Refeitório').room('dA', 20, 13, 10, 11, 'Água e banheiros').name('Corredor', 1, 10, 28, 3).fill('g', 2, 15, 7, 7);
        p.door('porta 7 9 | automatica 22 9 | porta 5 13 | automatica 15 13 w2 | porta 25 13 | escada 27 10 up');
        p.put('beliche 1 1 | beliche 3 1 t1 | beliche 5 1 t2 | beliche 7 1 | beliche 9 1 t1 | beliche 11 1 | beliche 13 1 t2 | beliche 1 7 r2 t1 | beliche 3 7 r2 | beliche 10 7 r2 t2 | beliche 12 7 r2 | guarda-roupa 8 8 r2 t1 | tapete 5.5 4 w5 h2 t2 | mochila 9 5 | mala 14 4 t2');
        p.put('mesa-reuniao 19 4 w6 h2 | cadeira 20 3 t3 | cadeira 22 3 t3 | cadeira 24 3 t3 | cadeira 20 6 r2 t3 | cadeira 22 6 r2 t3 | cadeira 24 6 r2 t3 | tela 19 1 w5 | console 25 1 w4 | cama 17 7 w2 h2 t4 | cofre 16 1 | arquivo 28 8 r2 | arquivo 27 8 r2 | bandeira 16 5 r3 t2');
        p.put('gerador 2.5 15 | gerador 6 15 | gerador 2.5 18.5 t1 | nucleo 6 18 w2.5 h2.5 t1 | combustivel 1 21 w2 h2 | painel-eletrico 9 14 | painel-eletrico 8 14 | tubulacao 1 14 r1 w4 | valvula 1 18.5 | barril 9 22 | barril 8 22 t2 | cabos 4 17.5 w3');
        p.put('mesa 12 17 w3 t2 | mesa 16 17 w3 t2 | cadeira 12 16 t3 | cadeira 14 16 t3 | cadeira 16 16 t3 | cadeira 18 16 t3 | cadeira 12 18 r2 t3 | cadeira 14 18 r2 t3 | cadeira 16 18 r2 t3 | cadeira 18 18 r2 t3 | geladeira 11 22 r2 | geladeira 12 22 r2 | fogao 13 22 r2 | pia 14 22 r2 | estante 16 22 w3 r2 | jukebox 19 14 | venda 11 14 t1');
        p.put('tanque 21 14 w2 h2 t1 | tanque 23.5 14 w1.5 h1.5 t1 | tubulacao 26 14 w3 t1 | valvula 28 16 | pia 21 22 r2 | pia 22 22 r2 | pia 23 22 r2 | lavatorio 28 22 | lavatorio 28 20 | biombo 26 21 w2 | biombo 26 19 w2 | botijao 21 18 | caixa 21 19 t1');
        p.light('4 5 5 quente .6 | 11 5 5 quente .6 | 22 4.5 6 fria .75 | 7 11.5 5 fria .5 | 15 11.5 5 fria .5 | 23 11.5 5 fria .5 | 5 18 6 fogo .6 | 15.5 18 5.5 quente .75 | 25 18 5 fria .7');
        return p;
      }, -1]]
    },
    {
      id: 'esconderijo', name: 'Esconderijo', env: 'Cidade', use: 'Emboscada, conversa', dark: 0.7, words: 'gangue saqueador casa oficina',
      about: 'Garagem na frente, sala de jogo atrás e, no porão, o cofre e um túnel que ninguém devia conhecer.',
      floors: [['Térreo', () => {
        const p = plan(24, 18);
        p.room('aC', 0, 0, 24, 18).room('aC', 0, 0, 12, 18, 'Garagem').room('dC', 11, 0, 7, 7, 'Cozinha').room('iC', 11, 6, 13, 12, 'Sala de jogo').room('iC', 17, 0, 7, 7, 'Escada');
        p.door('garagem 3 17 w4 | porta 9 17 | porta 11 10 | porta 14 6 | porta 20 6 | porta 17 3 | secreta 23 4 | janela 14 17 w3 | janela 19 17 w3 | janela 13 0 w3 | janela 23 9 w3 | escada-mao 18 1 down');
        p.put('carro 2 9 r2 t1 | moto 6 10 t0 | moto 8 10 t3 | moto 9 14 r1 t2 | bancada 1 1 w4 | solda 6 1 | pneus 1 3 | pneus 1 4 r1 | motor 3 3.5 | caixa-metal 10 1 | caixa-metal 10 2 t1 | pilha-caixas 9 4 | barril 1 6 t1 | barril-chamas 5.5 6 | combustivel 1 14 w2 h2 t1 | sucata 8 7 w2 h2 | lixeira 1 16 t2');
        p.put('geladeira 12 1 | fogao 13 1 | pia 14 1 | caixa 16 1 | mesa-redonda 14 3 w1.5 h1.5 t1 | banqueta 13 3.2 | banqueta 15.6 3.4 | lixeira 12 5 | sinuca 13 8 | jukebox 22 7 | mesa-redonda 18 8 t2 | cadeira 17 8.5 r3 t5 | cadeira 20 8.5 r1 t5 | cadeira 18.5 10 r2 t5 | cronos 18.8 8.8');
        p.put('bebidas 12 13 w3 r3 | balcao 13.5 13 w3 r1 t1 | banqueta 15 13 t2 | banqueta 15 15 t2 | tapete 17 12 w4 h3 t0 | sofa 17 15 w4 r2 t4 | televisao 18 11 | poltrona 22 13 r1 t4 | bandeira 16 7 t3 | arma 22 16 | planta 12 16 | mala 22 5 t1 | cadeira 21 2 r1 t1 | estante 20 1 w3 | terminal 22 3 r1 t2');
        p.light('5.5 5 5.5 fogo .5 | 6 12.5 5.5 fria .6 | 14.5 3.5 3.5 quente .7 | 20 3.5 3.5 quente .55 | 15 10 5 roxa .6 | 20 13 5 rosa .6');
        return p.entry('5 16 Garagem | 9 16 Porta da rua | 22 4 Saída secreta');
      }], ['Porão', () => {
        const p = plan(24, 18);
        p.fill('F', 0, 8, 12, 9).trail('k', [0, 13, 5, 12, 11, 12], 2, 2).room('aC', 11, 0, 13, 18).room('fC', 11, 0, 7, 7, 'Cofre').room('aC', 17, 0, 7, 7, 'Escada').room('aC', 11, 6, 13, 12, 'Oficina de armas').name('Túnel', 1, 11, 9, 3);
        p.door('blindada 13 6 locked | porta 20 6 | secreta 11 12 | escada-mao 18 1 up');
        p.put('cofre 12 1 | cofre 13 1 | cofre 14 1 | cronos 12 3 | cronos 13 3.4 | cronos 12.4 4.2 | mala 15 5 | bau 15 3 r1 | caixa 22 1 | caixa 22 2 t1 | barril 22 5 | bancada 13 8 w4 | cadeira 14 9 r2 t1 | bancada 18 8 w4 | cadeira 19 9 r2 t1 | arma 16 11 | arma 18 11.2 a30 | mesa 15.5 12 w4 t3 | caixa-metal 22 16 | caixa-metal 21 16 t1 | caixa-metal 22 15 t2 | reagentes 12 16 w3 r2 | barril-toxico 16 16 | drone-desligado 20 13 | guarda-roupa 22 11 r1 t1 | gerador 12 13.5 t1 | lanterna 3 12 r3 | pedra 7 12 | pedra 5 11');
        p.light('13.5 3.5 4 fogo .6 | 20 3.5 3.5 quente .5 | 15 10 5 fria .65 | 20 13 5 quente .6');
        return p.entry('0 13 Saída do túnel');
      }, -1]]
    },
    {
      id: 'hospital', name: 'Hospital', env: 'Cidade', use: 'Terror, resgate', dark: 0.45, words: 'médico doente ambulância saúde',
      about: 'Emergência, exames e farmácia na entrada. Enfermarias e cirurgia em cima, necrotério e máquinas embaixo.',
      floors: [['Térreo', () => {
        const p = plan(50, 40);
        p.room('dA', 0, 0, 50, 40).room('eA', 0, 0, 23, 18, 'Emergência').room('dA', 27, 0, 12, 10, 'Farmácia').room('eA', 38, 0, 12, 10, 'Tomografia').room('dA', 27, 9, 8, 9, 'Consultório 1').room('dA', 34, 9, 8, 9, 'Consultório 2').room('eA', 41, 9, 9, 9, 'Triagem');
        p.room('cA', 0, 22, 23, 18, 'Espera').room('iA', 27, 22, 12, 9, 'Lanchonete').room('hA', 27, 30, 12, 10, 'Administração').room('aA', 38, 22, 12, 18, 'Ambulâncias').name('Corredor', 1, 18, 48, 4);
        p.door('automatica 24 39 w2 | automatica 10 17 w2 | automatica 22 8 w2 | porta 27 4 locked | automatica 45 9 w2 | porta 30 17 | porta 37 17 | automatica 44 17 w2 | automatica 10 22 w2 | automatica 22 28 w3 open | porta 27 26 | porta 27 34 locked | automatica 43 22 w2 | garagem 42 39 w4 | janela 3 0 w4 | janela 11 0 w4 | janela 0 4 w4 | janela 0 11 w4 | janela 30 0 w3 | janela 42 0 w3 | janela 49 12 w3 | janela 0 26 w4 | janela 0 33 w4 | janela 4 39 w4 | janela 14 39 w4 | janela 31 39 w4 | elevador 47 18 | elevador 47 20 | escada 1 18 up | escada 23 1 down');
        p.rep(6, 3, 0, 'cama-hospitalar 2 1 | soro 3 1 | biombo 4 1 r1 w2').rep(2, 3, 0, 'cama-hospitalar 2 15 r2 t1 | monitor 3 16 r2 | biombo 4 15 r1 w2 | cama-hospitalar 14 15 r2 t2 | monitor 15 16 r2 | biombo 16 15 r1 w2');
        p.put('balcao 7 9 w8 t2 | mesa-computador 8 8 t2 | mesa-computador 12 8 t2 | cadeira 8.5 7 t3 | cadeira 12.5 7 t3 | arquivo 10 8 | arquivo 11 8 | estacao-medica 1 6 r3 | remedios 1 8 r3 | remedios 1 9 r3 | pia 1 11 r3 | lavatorio 1 12 r3 | maca 18 6 | maca 20 6 | cadeira-rodas 18 10 | cadeira-rodas 20 14 a20 | sangue 18 12 | sangue 11 12 | planta 21 16 | bebedouro 21 4 r1');
        p.rep(5, 2, 0, 'remedios 28 1').put('estante 30 3 w6 t0 | estante 30 5 w6 t1 | balcao 29 7 w5 t2 | cadeira 31 8 r2 t3 | geladeira 37 4 r1 | geladeira 37 5 r1 | cofre 37 8 r1 | caixa 35 8 t1 | terminal 28 8 r2');
        p.put('tomografo 43 2 | console 39 7 r3 w2 | cadeira 40 7.5 r1 t3 | biombo 41 5 r1 w4 t0 | remedios 48 1 | monitor 46 2 | soro 42 2 | pia 48 8 r2');
        p.rep(2, 7, 0, 'mesa-computador 28 11 t2 | cadeira 28.5 10 t3 | cadeira 28.5 12.4 r2 t1 | maca 33 10 | pia 32 10 | remedios 31 10 | arquivo 28 16 r2 | planta 33 16');
        p.put('mesa-computador 42 11 t2 | cadeira 42.5 10 t3 | maca 47 10 | monitor 48 11 | soro 48 10 | estacao-medica 42 15 r3 | cadeira 48 14 r1 t2 | cadeira 48 15 r1 t2 | cadeira 48 16 r1 t2 | lavatorio 47 16 r2');
        p.rep(6, 1, 0, 'cadeira 3 26 t2 | cadeira 3 29 t2 | cadeira 3 32 t2 | cadeira 12 26 t2 | cadeira 12 32 t2').put('televisao 6 37 r2 | tapete 9 33.4 w6 h3 t1 | balcao 18 34 r1 w4 t2 | cadeira 19.4 35.5 r1 t3 | mesa-computador 20.6 34 r1 t2 | arquivo 21 38 r2 | arquivo 20 38 r2 | planta 1 23 | planta 21 23 | planta 1 38 | planta 14 38 | venda 3 23 | venda 4 23 t1 | bebedouro 5 23 | lixeira 6 23 | mesa 9.4 29 w2 t2 | cadeira-rodas 16 24 a30 | neon 13 23 t3 | catraca 23 36 | catraca 26 36 | planta 23 22 | planta 26 22');
        p.put('fogao 28 23 | pia 29 23 | geladeira 30 23 | venda 37 23 t1 | balcao 28 25 w4 t1 | mesa-redonda 33 24 t2 | cadeira 32 24.5 r3 t1 | cadeira 35 24.5 r1 t1 | mesa-redonda 34 27.4 t2 | cadeira 33 28 r3 t1 | cadeira 36 28 r1 t1 | mesa-redonda 29 28 t2 | cadeira 31 28.5 r1 t1 | lixeira 37 29');
        p.rep(3, 3, 0, 'mesa-computador 29 32 t1 | cadeira 29.5 33 r2 t3').put('mesa-computador 29 36 t1 | cadeira 29.5 37 r2 t3 | arquivo 37 32 r1 | arquivo 37 33 r1 | arquivo 37 34 r1 | cofre 37 38 r1 | impressora 28 38 r2 | estante 32 38 w4 r2 | planta 37 31');
        p.put('van 40 24 t0 | van 45 24 t0 | van 45 31 t0 | maca 43 27 | caixa 39 38 | caixa 40 38 t1 | pneus 48 37 | pneus 48 38 | botijao 39 34 | botijao 39 35 t1 | faixa-perigo 42 36 w4 | bancada 39 30 r3 w3 | sangue 43 30 | emergencia 44 23');
        p.light('6 4 5.5 fria .85 | 15 4 5.5 fria .85 | 6 13 5.5 fria .8 | 16 13 5.5 fria .8 | 33 5 5 fria .7 | 44 4.5 5 ciano .7 | 30.5 13.5 4 fria .75 | 37.5 13.5 4 fria .75 | 45 13.5 4 fria .75 | 7 20 5 fria .65 | 18 20 5 fria .65 | 31 20 5 fria .65 | 42 20 5 fria .65 | 25 8 5 fria .6 | 25 28 5 fria .65 | 25 36 5 fria .75 | 7 28 6 quente .65 | 16 28 6 quente .65 | 12 35 6 quente .65 | 33 26 5 quente .75 | 33 35 5 fria .6 | 44 27 6 fria .55 | 44 35 5 vermelha .45');
        return p.entry('25 38 Entrada | 44 38 Ambulâncias');
      }], ['Enfermarias', () => {
        const p = plan(50, 40);
        p.room('dA', 0, 0, 50, 40).room('eA', 0, 0, 23, 18, 'Enfermaria A').room('eA', 0, 22, 23, 18, 'Enfermaria B').room('eA', 27, 0, 12, 11, 'Cirurgia 1').room('eA', 38, 0, 12, 11, 'Cirurgia 2').room('dA', 27, 10, 23, 8, 'Preparo').room('eA', 27, 22, 23, 10, 'Tratamento intensivo').room('iA', 27, 31, 12, 9, 'Descanso').room('hA', 38, 31, 12, 9, 'Diretoria').name('Corredor', 1, 18, 48, 4);
        p.fill('G', 28, 26, 18, 1).fill('G', 33, 23, 1, 3).fill('G', 39, 23, 1, 3).fill('G', 45, 23, 1, 4);
        p.door('automatica 11 17 w2 | automatica 11 22 w2 | automatica 22 8 w2 | automatica 22 30 w2 | automatica 32 10 w2 | automatica 43 10 w2 | automatica 30 17 w2 | automatica 42 17 w2 | automatica 27 28 w2 | porta 30 26 | porta 36 26 | porta 42 26 | porta 27 35 | porta 38 35 locked | janela 3 0 w5 | janela 13 0 w5 | janela 0 4 w4 | janela 0 11 w4 | janela 0 26 w4 | janela 0 33 w4 | janela 3 39 w5 | janela 13 39 w5 | janela 49 25 w4 | janela 31 39 w4 | janela 42 39 w4 | elevador 47 18 | elevador 47 20 | escada 1 18 down');
        p.rep(6, 3.4, 0, 'cama-hospitalar 1.6 1 | soro 2.6 1 | biombo 3.8 1 r1 w2.4 | cama-hospitalar 1.6 37 r2 t2 | arquivo 2.6 38 r2');
        p.rep(3, 3.4, 0, 'cama-hospitalar 1.6 15 r2 t1 | arquivo 2.6 16 r2 | cama-hospitalar 1.6 23 t1 | soro 2.6 23').rep(2, 3.4, 0, 'cama-hospitalar 15.2 15 r2 t1 | arquivo 16.2 16 r2 | cama-hospitalar 15.2 23 t1 | soro 16.2 23 | biombo 3.8 23 r1 w2.4 | biombo 17.4 23 r1 w2.4'); // o quarto leito tamparia a porta
        [0, 22].forEach((y) => p.put('balcao 8 ' + (y + 8) + ' w6 t2 | cadeira 10 ' + (y + 7) + ' t3 | estacao-medica 3 ' + (y + 8) + ' | cadeira-rodas 18 ' + (y + 9) + ' a20 | planta 21 ' + (y + 12) + ' | remedios 15 ' + (y + 8)));
        p.rep(2, 11, 0, 'mesa-cirurgica 32 4 | braco-robotico 30 3 | monitor 33 3.4 | soro 33.4 5 | reagentes 28 1 w3 | remedios 32 1 | remedios 33 1 | lavatorio 36 1 | botijao 37 3 r1 | botijao 37 4 r1 t2 | estacao-medica 35 8 r2 | sangue 32 6.4');
        p.put('pia 28 11 | pia 29 11 | pia 30 11 | lavatorio 31 11 | guarda-roupa 35 11 t1 | guarda-roupa 37 11 t1 | maca 40 11 | maca 41 11 | cama-hospitalar 47 11 t2 | soro 48 11 | biombo 46 11 r1 w2.4 | cama-hospitalar 47 15 r2 | estante 34 16 w4 r2 t1 | remedios 28 16 r2 | remedios 29 16 r2 | planta 33 16');
        p.rep(3, 6, 0, 'cama-hospitalar 30 23 t0 | monitor 29 23 | soro 31 23 | remedios 32 23').put('balcao 32 29 w8 t2 | mesa-computador 33 28 t2 | mesa-computador 37 28 t2 | cadeira 33.5 30 r2 t3 | cadeira 37.5 30 r2 t3 | capsula-dormir 47 23 | capsula-dormir 48 23 | criogenica 46 28 | criogenica 48 28 | planta 28 30');
        p.put('beliche 28 32 | beliche 30 32 t1 | beliche 32 32 t2 | sofa 35 32 w3 t2 | mesa 35 33.4 w2 | geladeira 37 38 r2 | fogao 36 38 r2 | pia 35 38 r2 | televisao 31 38 r2 | tapete 30 35 w4 h2 t2 | mesa 42 34 w3 t1 | cadeira 43 33 t3 | poltrona 42 36 r2 t3 | poltrona 44 36 r2 t3 | estante 39 32 w2 t0 | cofre 48 32 | estante 47 38 w2 r2 | planta 39 38 | planta 45 32 | tapete 41 33.4 w5 h3.4 t1');
        p.put('planta 24 1 | planta 25 38 | banco 24 5 r1 | banco 26 12 r1 | banco 15 18 | banco 33 21 r2 | venda 5 18 t1 | bebedouro 6 18 | cadeira-rodas 20 20');
        p.light('6 4.5 5.5 fria .75 | 16 4.5 5.5 fria .75 | 6 13 5.5 fria .7 | 16 13 5.5 fria .7 | 6 26 5.5 fria .7 | 16 26 5.5 fria .7 | 6 35 5.5 fria .7 | 16 35 5.5 fria .7 | 33 5 5 fria .95 | 44 5 5 fria .95 | 32 14 5 fria .7 | 43 14 5 fria .7 | 30.5 24.5 3 ciano .7 | 36.5 24.5 3 ciano .7 | 42.5 24.5 3 ciano .7 | 36 29 6 fria .6 | 33 35 5 quente .65 | 44 35 5 quente .7 | 7 20 5 fria .55 | 18 20 5 fria .55 | 31 20 5 fria .55 | 42 20 5 fria .55 | 25 8 5 fria .5 | 25 31 5 fria .5');
        return p;
      }], ['Subsolo', () => {
        const p = plan(50, 40);
        p.room('aA', 0, 0, 50, 40).room('eA', 0, 0, 23, 18, 'Necrotério').room('aA', 0, 22, 23, 18, 'Arquivo morto').room('dA', 27, 0, 23, 9, 'Lavanderia').room('eB', 27, 8, 23, 10, 'Banco de órgãos').room('fA', 27, 22, 23, 18, 'Máquinas').name('Corredor', 1, 18, 46, 4);
        p.fill('A', 14, 1, 1, 8).fill('A', 14, 8, 9, 1);
        p.door('automatica 9 17 w2 | porta 14 5 | porta 6 22 locked | porta 27 4 | blindada 34 17 locked | automatica 33 22 w2 | elevador 47 18 | elevador 47 20 | escada 23 1 up');
        p.put('gavetas-frias 1 1 w6 | gavetas-frias 7 1 w6 | gavetas-frias 1 4 r3 w6 | gavetas-frias 1 10 r3 w6 | mesa-cirurgica 5 6 | mesa-cirurgica 8 6 | mesa-cirurgica 11 6 | corpo 8 6 t2 | sangue 8.4 8 | bancada 4 11 w4 | bancada 9 11 w4 | pia 21 10 r1 | pia 21 11 r1 | lavatorio 21 13 r1 | remedios 18 9 | reagentes 15 9 w3 | maca 4 14 | maca 6 14 | corpo 6 14 t0 | mesa-computador 17 14 r2 t2 | cadeira 17.5 13 t3 | arquivo 19 16 r2 | arquivo 20 16 r2 | arquivo 21 16 r2 | emergencia 12 16');
        p.put('tumba 16 1 t0 | tumba 18 1 t0 | tumba 20 1 t0 | altar 16 5 w3 h1.6 t3 | banco 19.6 5 r1 | planta 21 7');
        p.rep(4, 0, 4, 'estante 3 24 w7 t1 | estante 12 24 w7 t1').put('caixa 1 23 | caixa 1 24 t1 | caixa 1 37 | pilha-caixas 20 36 | caixa 20 24 | teia 0.8 34 | teia 20 22.8 | mesa 9.4 38 w2 r2 | cadeira 10 37 t4 | lanterna 11 36.6 | sangue 14 34 | ossada 5 38 | rack 20 28 r1 w3 x');
        p.rep(6, 1, 0, 'maquina-lavar 29 1').rep(4, 1, 0, 'maquina-lavar 38 1').put('mesa 31 4 w4 t2 | mesa 38 4 w4 t2 | caixa 44 1 | caixa 45 1 t1 | estante 46 1 w3 | lixeira 48 4 | cama-hospitalar 47 5 | cama-hospitalar 45 5 t1 | pia 29 7 r2 | pia 30 7 r2 | biombo 35 6 w3');
        p.rep(5, 2, 0, 'criogenica 30 9').rep(4, 2, 0, 'tanque 40.6 9 w1.6 h1.6 t2').put('contencao 31 14 w2 h2 | contencao 35 14 w2 h2 | reagentes 40 16 w4 r2 | microscopio 44 16 r2 | centrifuga 45 16 r2 | bancada 40 13 w5 | cadeira 42 14 r2 t3 | geladeira 28 16 r2 | geladeira 29 16 r2 | console 47 12 r1 w3 | amostras 47 16 r2 | barril-toxico 28 9');
        p.put('gerador 29 24 | gerador 29 27 | gerador 29 30 t2 | nucleo 37 28 w3 h3 t0 | tubulacao 33 25 r1 w8 t1 | tubulacao 43 25 r1 w8 t2 | tubulacao 35 34 w8 | valvula 34 34 | valvula 43 34 t1 | combustivel 45 36 w3 h3 | combustivel 41 36.4 w2 h2 t2 | painel-eletrico 48 25 r1 | painel-eletrico 48 26 r1 | painel-eletrico 48 27 r1 | exaustor 45 23 w2 h2 | exaustor 38 23 w4 h2 | bancada 29 38 w4 r2 | motor 34 38 | caixa-metal 28 35 t1 | caixa-metal 28 36 | botijao 28 33 | cabos 31 26 w2 | emergencia 36 32');
        p.put('maca 12 19 r1 | caixa 20 18 | caixa 21 18 t1 | cadeira-rodas 38 21 r2 | tubulacao 24 5 r1 w10 t0 | sangue 14 20 | emergencia 25 16 | lixeira 30 18');
        p.light('7 7 6 fria .7 | 18 13 5 fria .6 | 18 4 4 quente .45 | 7 13 5 fria .5 | 11 27 5 quente .35 | 11 35 5 quente .4 | 33 5 5 fria .6 | 43 5 5 fria .6 | 33 12 5 ciano .65 | 43 12 5 verde .55 | 38 29 7 ciano .6 | 31 27 5 fogo .45 | 45 36 5 vermelha .45 | 8 20 5 fria .4 | 20 20 5 fria .4 | 34 20 5 fria .4 | 44 20 4 fria .4');
        return p;
      }, -1]]
    },
    {
      id: 'base', name: 'Base militar', env: 'Zona externa', use: 'Infiltração, combate', dark: 0.5, words: 'quartel exército soldado',
      about: 'Portão, pátio com pista de pouso, garagem e alojamento. O comando fica no andar de cima do prédio.',
      floors: [['Térreo', () => {
        const p = plan(60, 40);
        p.room('aA', 0, 0, 60, 40).room('aA', 0, 0, 36, 23).room('hA', 0, 0, 19, 11, 'Alojamento').room('dA', 18, 0, 18, 11, 'Refeitório').room('fB', 0, 13, 13, 10, 'Arsenal').room('eA', 12, 13, 11, 10, 'Enfermaria').room('aA', 22, 13, 14, 10, 'Celas').room('aC', 40, 0, 20, 15, 'Garagem').name('Pátio', 2, 26, 36, 12).name('Pista de pouso', 42, 19, 14, 14).name('Corredor', 1, 11, 34, 2);
        p.fill('b', 26, 23, 8, 16).fill('b', 36, 15, 23, 3).fill('b', 34, 23, 6, 3).fill('b', 36, 1, 4, 24).fill('A', 26, 14, 1, 5).fill('A', 30, 14, 1, 5);
        p.fill('I', 23, 18, 12, 1);
        p.door('garagem 28 39 w5 | automatica 35 11 w2 | porta 9 10 | automatica 26 10 w2 | blindada 6 13 locked | automatica 17 13 | cela 22 20 | porta 30 22 locked | garagem 42 14 w4 | garagem 47 14 w4 open | garagem 53 14 w4 | cela 24 18 locked | cela 28 18 locked | cela 32 18 open | janela 3 0 w3 | janela 9 0 w3 | janela 14 0 w3 | janela 22 0 w4 | janela 29 0 w4 | janela 0 3 w4 | janela 15 22 w4 | escada 1 11 r1 up');
        p.rep(6, 2.6, 0, 'beliche 2 1').rep(4, 2.6, 0, 'beliche 2 8 r2 t1').put('beliche 15 8 r2 t1 | guarda-roupa 13 9 r2 t1 | mesa-redonda 8 4.4 | cadeira 7 5 r3 t4 | cadeira 10 5 r1 t4 | mochila 5 4 | mochila 12 5 t1 | mala 4 6 t1 | bandeira 16 5 t1 | tapete 13 3.6 w3 h2 t2');
        p.rep(3, 4, 0, 'mesa 21 3.4 w3 t2 | banco 21.5 2.4 | banco 21.5 4.6 r2 | mesa 21 6.8 w3 t2 | banco 21.5 5.8 | banco 21.5 8 r2').put('fogao 33 1 r0 | fogao 34 1 | geladeira 34 2 r1 | geladeira 34 3 r1 | pia 34 5 r1 | balcao 33 4 r1 w4 | venda 19 1 t2 | lixeira 19 9 | televisao 19 5 r3');
        p.put('suporte-armas 1 14 w4 | suporte-armas 8 14 w4 | suporte-armas 1 16 r3 w3 | caixa-metal 11 16 | caixa-metal 11 17 t1 | caixa-metal 11 18 t2 | caixa-metal 11 19 t3 | mesa 4 17 w4 t3 | arma 4.4 17 | arma 6 17 | cofre 1 21 r2 | cofre 2 21 r2 | pilha-caixas 9 20 | suporte-armas 4 21 w4 r2 | drone-desligado 7 19 | emergencia 7 14');
        p.put('cama-hospitalar 13 14 | soro 14 14 | biombo 15 14 r1 w2 | cama-hospitalar 20 14 t1 | monitor 21 14 | biombo 19 14 r1 w2 | mesa-cirurgica 17 18 | remedios 13 18 r3 | remedios 13 19 r3 | estacao-medica 13 21 r2 | pia 21 18 r1 | lavatorio 21 19 r1 | maca 20 17 r1');
        p.put('beliche 23 14 | vaso-sanitario 25 14 | beliche 27 14 t1 | vaso-sanitario 29 14 | beliche 31 14 | vaso-sanitario 34 14 | sangue 28 16 | mesa 24 20 w2 t3 | cadeira 24.5 21 r2 t3 | camera 33 19 | arquivo 28 21 r2 | arquivo 27 21 r2 | corpo 31.4 16 r1 t2');
        p.put('caminhao 42 2 t1 | mecha 47.6 3 | carro 54 5 t5 | moto 57 5 t0 | moto 58 5 t3 | bancada 46 1 w5 | solda 52 1 | motor 54 1 | pneus 58 1 | pneus 57 1 | braco-robotico 51 5 | combustivel 55 11 w3 h2 t2 | caixa-metal 47 11 t1 | caixa-metal 48 11 | caixa-metal 47 12 t2 | estante 41 11 r3 w3 t1 | empilhadeira 51 10 r1 | faixa-perigo 42 13 w4 | faixa-perigo 47 13 w4 | faixa-perigo 53 13 w4');
        p.put('pouso 42 19 w14 h14 | aeronave 46.5 22.6 t1 | emergencia 42 19 | emergencia 55 19 | emergencia 42 32 | emergencia 55 32 | holofote 40 18 r3 | holofote 57 18 r1 | combustivel 52 35 w2 h2 | caixa-metal 40 33 t1 | caixa-metal 40 34 | pilha-caixas 38 35');
        p.put('torre-vigia 1 36 | torre-vigia 56 36 r3 | torre-vigia 36 1 r1 | balcao 24 36 r1 w3 t2 | cadeira 23 37 r3 t3 | sacos-areia 24 34 w2 | sacos-areia 34 34 w3 | sacos-areia 35 37 w2 | barricada 28 33 t1 | barricada 31 34 | holofote 25 38 r2 | holofote 36 38 r2 | faixa-perigo 28 38 w5 | camera 27 38');
        p.rep(4, 3, 0, 'mesa-virada 3 24 t1').put('sacos-areia 2 32 w5 | sacos-areia 8 32 w5 | suporte-armas 15 32 w2 | caixa 17 32 | tenda 15 25 r1 t0 | tenda 20 25 r3 t0 | bandeira 14 36 t1 | bandeira 17 36 t3 | caixa-metal 13.4 25.4 t1 | carro 21 30 t0 r2 | pneus 20 37 | faixa-perigo 2 30 w12');
        p.put('faixa-pista 30 24 r1 w14 h1 | cone 26 28 | cone 33 28');
        p.light('5 5 5 quente .6 | 13 5 5 quente .6 | 23 5 5 fria .75 | 31 5 5 fria .75 | 6 17 5 vermelha .55 | 17 17 5 fria .8 | 24.5 16 3 fria .45 | 28.5 16 3 fria .4 | 32.5 16 3 fria .4 | 28 20.4 4 fria .5 | 45 7 6 fria .7 | 54 7 6 fria .7 | 10 12 4 fria .5 | 24 12 4 fria .5 | 49 26 8 fria .5 | 30 30 6 fria .45 | 8 28 6 fria .4 | 19 34 5 fria .4 | 38 20 5 fria .4');
        return p.entry('30 38 Portão | 49 33 Pista de pouso');
      }], ['Comando', () => {
        const p = plan(60, 40);
        p.room('hA', 0, 0, 36, 23).room('fB', 0, 0, 23, 11, 'Sala de guerra').room('gB', 22, 0, 14, 11, 'Comunicações').room('iA', 0, 13, 12, 10, 'Gabinete').room('hA', 11, 13, 13, 10, 'Oficiais').room('aH', 23, 13, 13, 10, 'Terraço').name('Corredor', 1, 11, 34, 2).fill('A', 23, 13, 1, 10).fill('A', 23, 13, 13, 1);
        p.door('blindada 11 10 w2 locked | porta 28 10 locked | porta 6 13 | porta 17 13 | porta 30 13 | janela 3 0 w4 | janela 14 0 w4 | janela 26 0 w4 | janela 0 16 w4 | janela 3 22 w4 | janela 15 22 w5 | janela 35 11 w2 | escada 1 11 r1 down');
        p.put('mesa-reuniao 7 4 w8 h3 | holoprojetor 10 4.5 t0 | cadeira 8 3 t3 | cadeira 10 3 t3 | cadeira 12 3 t3 | cadeira 8 7 r2 t3 | cadeira 10 7 r2 t3 | cadeira 12 7 r2 t3 | cadeira 6 5 r3 t3 | cadeira 15 5 r1 t3 | tela 8 1 w6 | tela 1 3 r3 w4 t1 | console 1 9 w4 r2 | console 17 9 w4 r2 t1 | cadeira 2.5 8 t3 | cadeira 18.5 8 t3 | bandeira 19 2 t1 | bandeira 19 3.4 t3 | planta 21 1 | planta 1 1');
        p.rep(3, 4, 0, 'console 23 3 w3 | cadeira 24 4 r2 t3 | rack 23 6 w3').put('rack 23 1 w4 | rack 30 1 w4 | terminal 34 8 r1 | painel-eletrico 34 6 r1 t0 | cabos 23 8 w4 | cofre 23 9 r2');
        p.put('mesa 4 17 w3 t1 | cadeira 5 16 t0 | poltrona 4 19 r2 t0 | poltrona 6 19 r2 t0 | tapete 3 15.6 w5 h5 t0 | estante 1 14 w3 | cofre 10 14 | bebidas 8 14 w2 | sofa 9 21 w2 r2 t0 | planta 1 21 | bandeira 1 19 t1 r3');
        p.put('cama 12 14 w1.5 h2 t1 | cama 21 14 w1.5 h2 t1 | guarda-roupa 14 14 | guarda-roupa 19 14 | cama 12 20 r2 w1.5 h2 | cama 21 20 r2 w1.5 h2 | mesa-computador 15 21 r2 | cadeira 15.5 20 t3 | tapete 15 16 w5 h3 t1 | poltrona 16 17 r3 t3 | poltrona 18 17 r1 t3');
        p.put('antena 32 15 | antena 32 18 | sacos-areia 25 20.6 w4 | sacos-areia 31 20.6 w3 | holofote 24 20 r2 | holofote 34 20 r2 | suporte-armas 25 14 w2 | caixa-metal 28 14 t1 | gerador 25 16 t2 | cabos 27 17 w4');
        p.light('5 5 5 ciano .6 | 11 5 6 ciano .7 | 18 5 5 ciano .6 | 26 5 5 verde .55 | 32 5 5 verde .55 | 6 17.5 5 quente .75 | 17 17.5 5 quente .65 | 9 12 5 fria .5 | 22 12 5 fria .5 | 30 17 5 fria .4');
        return p;
      }]]
    },
    {
      id: 'prisao', name: 'Prisão', env: 'Cidade', use: 'Fuga, resgate', dark: 0.5, words: 'cadeia cela preso penitenciária',
      about: 'Dois blocos de celas com controle no meio, pátio, refeitório e triagem. A solitária fica em cima.',
      floors: [['Térreo', () => {
        const p = plan(50, 40);
        p.room('aA', 0, 0, 50, 40).room('aA', 0, 0, 22, 21, 'Bloco A').room('aA', 28, 0, 22, 21, 'Bloco B').room('fA', 21, 0, 8, 10, 'Controle').name('Revista', 22, 10, 6, 10).room('cA', 0, 20, 28, 20, 'Pátio').room('dA', 27, 20, 23, 11, 'Refeitório').room('dA', 27, 30, 14, 10, 'Triagem').room('hA', 40, 30, 10, 10, 'Administração');
        [0, 28].forEach((x, k) => {
          p.fill('I', x + 6, 1, 1, 19).fill('I', x + 15, 1, 1, 19);
          for (let i = 1; i < 5; i++) p.fill('A', x + 1, i * 4, 6, 1).fill('A', x + 15, i * 4, 6, 1);
          for (let i = 0; i < 5; i++) p.door('cela ' + (x + 6) + ' ' + (i * 4 + 2) + ' ' + ['locked', 'locked', 'open', 'locked', 'locked'][(i + k) % 5] + ' | cela ' + (x + 15) + ' ' + (i * 4 + 2) + ' ' + ['locked', 'open', 'locked', 'locked', 'broken'][(i + k) % 5]);
          p.rep(5, 0, 4, 'beliche ' + (x + 1) + ' 1 t' + k + ' | vaso-sanitario ' + (x + 3) + ' 1 | pia ' + (x + 4) + ' 1 | beliche ' + (x + 20) + ' 1 t' + k + ' | vaso-sanitario ' + (x + 18) + ' 1 | pia ' + (x + 17) + ' 1');
          p.put('mesa-redonda ' + (x + 10) + ' 3 t2 | mesa-redonda ' + (x + 10) + ' 8 t2 | mesa-redonda ' + (x + 10) + ' 13 t2 | camera ' + (x + 7) + ' 1 | camera ' + (x + 14) + ' 19 r2 | faixa-perigo ' + (x + 7) + ' 18 w8').rep(3, 0, 5, 'banqueta ' + (x + 9) + ' 3.5 t3 | banqueta ' + (x + 12) + ' 3.5 t3');
          p.light((x + 10.8) + ' 4 6 fria .7 | ' + (x + 10.8) + ' 11 6 fria .6 | ' + (x + 10.8) + ' 17 6 fria .6 | ' + (x + 3.5) + ' 6 4 fria .3 | ' + (x + 18.5) + ' 6 4 fria .3 | ' + (x + 3.5) + ' 14 4 fria .3 | ' + (x + 18.5) + ' 14 4 fria .3');
        });
        p.fill('G', 21, 3, 1, 4).fill('G', 28, 3, 1, 4);
        p.door('automatica 21 15 w2 locked | automatica 28 15 w2 locked | blindada 24 9 locked | automatica 24 20 w2 | automatica 38 20 w2 | porta 31 30 | porta 45 30 locked | porta 40 36 | automatica 33 39 w2 | janela 43 39 w4 | janela 49 24 w4 | escada 11 16 up | escada 39 16 up | cela 27 25 w2 r1');
        p.put('console 22 1 w3 | console 25 1 w3 | cadeira 23 2 r2 t3 | cadeira 26 2 r2 t3 | rack 22 8 r2 | rack 23 8 r2 | cofre 27 8 r2 | tela 22 4 r3 w3 | tela 27 4 r1 w3 | catraca 23 13 | catraca 25 13 | faixa-perigo 22 11 w6 | camera 22 10 | emergencia 27 10 | mesa 22 17 r3 t3 | caixa 27 18');
        p.put('mesa-redonda 4 24 t0 | banco 3.4 23 | banco 4 26 r2 | mesa-redonda 9 24 t0 | banco 9 23 | banco 9 26 r2 | bancada 2 36 w4 r2 | pneus 7 36 | pneus 8 36 | caixa-metal 3 34 t2 | caixa-metal 4 34 t2 | arquibancada 19 34 r2 w7 h3 t1 | faixa-pista 13 28 w11 t1 h1 | faixa-pista 12.5 24 r1 w9 t1 h1 | faixa-pista 23.5 24 r1 w9 t1 h1 | bueiro 18 31 | torre-vigia 1 28 | holofote 1 21 r3 | holofote 26 21 r1 | holofote 1 38 r3 | lixeira 14 22 | corpo 16 26 a40 t1 | sangue 17 27.6 | arma 20 30');
        p.rep(3, 5, 0, 'mesa 30 24 w4 t2 | banco 30 23 | banco 32 23 | banco 30 25 r2 | banco 32 25 r2 | mesa 30 27 w4 t2 | banco 30 28 r2 | banco 32 28 r2').put('balcao 46 22 r1 w6 t2 | fogao 48 22 r1 | fogao 48 23 r1 | geladeira 48 25 r1 | pia 48 27 r1 | geladeira 48 26 r1 | camera 28 21 | lixeira 28 29 | bebedouro 29 21');
        p.put('balcao 32 34 w6 t2 | cadeira 33 33 t3 | cadeira 36 33 t3 | mesa-computador 34 32 t2 | catraca 32 37 | catraca 35 37 | guarda-roupa 28 31 t1 | biombo 30 31 r1 w3 t2 | banco 28 34 r3 | banco 28 36 r3 | camera 39 31 | arquivo 39 32 r1 | arquivo 39 33 r1 | planta 28 38 | planta 38 38 | tela 36 31 w2');
        p.rep(2, 0, 3, 'mesa-computador 42 32 t1 | cadeira 42.5 33 r2 t3 | mesa-computador 46 32 t1 | cadeira 46.5 33 r2 t3').put('cofre 48 38 r2 | estante 44 38 w3 r2 | arquivo 41 38 r2 | planta 48 31');
        p.light('24.5 4.5 5 ciano .65 | 24.5 15 5 fria .65 | 7 26 6 fria .45 | 18 26 7 fria .5 | 8 35 6 fria .4 | 34 25.5 6 fria .7 | 43 25.5 6 fria .7 | 34 35 6 fria .75 | 45 35 5 fria .65');
        return p.entry('33 38 Entrada | 12 30 Pátio');
      }], ['Andar das solitárias', () => {
        const p = plan(50, 40);
        p.room('aA', 0, 0, 22, 21, 'Bloco A').room('aA', 28, 0, 22, 21, 'Bloco B').room('aA', 21, 0, 8, 21, 'Posto da guarda').room('fB', 27, 20, 23, 20).name('Solitárias', 28, 31, 20, 2).fill('B', 48, 35, 1, 4).room('eA', 27, 20, 12, 10, 'Enfermaria').room('hA', 38, 20, 12, 10, 'Visitas');
        [0, 28].forEach((x, k) => {
          p.fill('I', x + 6, 1, 1, 19).fill('I', x + 15, 1, 1, 19).fill('g', x + 7, 1, 8, 19).fill('.', x + 9, 2, 4, 5).fill('.', x + 9, 9, 4, 6);
          for (let i = 1; i < 5; i++) p.fill('A', x + 1, i * 4, 6, 1).fill('A', x + 15, i * 4, 6, 1);
          for (let i = 0; i < 5; i++) p.door('cela ' + (x + 6) + ' ' + (i * 4 + 2) + ' ' + ['open', 'locked', 'locked', 'locked', 'locked'][(i + k) % 5] + ' | cela ' + (x + 15) + ' ' + (i * 4 + 2) + ' ' + ['locked', 'locked', 'locked', 'open', 'locked'][(i + k) % 5]);
          p.rep(5, 0, 4, 'beliche ' + (x + 1) + ' 1 t' + (k + 1) + ' | vaso-sanitario ' + (x + 3) + ' 1 | pia ' + (x + 4) + ' 1 | beliche ' + (x + 20) + ' 1 t' + (k + 1) + ' | vaso-sanitario ' + (x + 18) + ' 1 | pia ' + (x + 17) + ' 1');
          p.light((x + 7.8) + ' 5 5 fria .5 | ' + (x + 14) + ' 12 5 fria .5 | ' + (x + 3.5) + ' 10 4 fria .3 | ' + (x + 18.5) + ' 10 4 fria .3 | ' + (x + 11) + ' 17.5 5 fria .5');
        });
        for (let i = 0; i < 5; i++) p.room('fB', 28 + i * 4 - 1, 34, 5, 6).door('blindada ' + (29 + i * 4) + ' 34 ' + (i === 2 ? 'broken' : 'locked'));
        p.fill('G', 39, 25, 10, 1);
        p.door('automatica 21 15 w2 locked | automatica 28 15 w2 locked | escada 11 16 down | escada 39 16 down | porta 33 20 | blindada 33 29 locked | porta 41 20 | porta 46 29 locked | porta 38 23');
        p.rep(5, 4, 0, 'capsula-dormir 28 37 | vaso-sanitario 30 38 r2').put('console 44 31 w4 | cadeira 45.5 32 r2 t3 | camera 28 31 | emergencia 42 31 | faixa-perigo 28 33 w20 | sangue 37.4 36 | corpo 36.8 35 r1 t2 | arma 40 32');
        p.put('cama-hospitalar 28 21 | soro 29 21 | biombo 30 21 r1 w2 | cama-hospitalar 31 21 t1 | monitor 32 21 | estacao-medica 28 28 r2 | remedios 36 21 | remedios 37 21 | pia 37 24 r1 | maca 36 26 | mesa-computador 31 27 t2 | cadeira 31.5 28 r2 t3');
        p.rep(3, 3, 0, 'mesa 40 24 w2 t3 | cadeira 40.5 23 t3 | mesa 40 26 w2 t3 | cadeira 40.5 27 r2 t2').put('planta 48 21 | bebedouro 47 21 | camera 39 21 | banco 43 28 r2 | rack 22 1 w5 | painel-eletrico 27 1 | console 22 5 r3 w4 | cadeira 23 6.5 r1 t3 | mesa-redonda 24 9 t2 | cadeira 23 9.5 r3 t3 | cadeira 26 9.5 r1 t3 | suporte-armas 27 4 r1 w3 | guarda-roupa 22 19 r2 t1 | guarda-roupa 26 19 r2 t1 | sofa 24 19 w2 r2 t3 | faixa-perigo 22 13 w6');
        p.light('24.5 15 5 fria .5 | 24.5 5 5 vermelha .4 | 33 25 5 fria .75 | 44 23 5 fria .65 | 44 27 4 fria .5 | 34 32 6 vermelha .5 | 44 32 5 vermelha .5 | 38 37 3 fria .4');
        return p;
      }]]
    },
    {
      id: 'fabrica', name: 'Fábrica', env: 'Indústria', use: 'Combate, infiltração', dark: 0.55, words: 'indústria montagem robô produção',
      about: 'A linha de montagem ocupa quase tudo. Em cima, a sala de controle e as passarelas sobre as máquinas.',
      floors: [['Térreo', () => {
        const p = plan(50, 30);
        p.room('aA', 0, 0, 50, 30).room('fA', 0, 0, 35, 20, 'Linha de montagem').room('aA', 34, 0, 16, 16, 'Estoque').room('aA', 34, 15, 16, 15, 'Doca').room('dA', 0, 19, 11, 11, 'Vestiário').room('dA', 10, 19, 13, 11, 'Refeitório').room('aA', 22, 19, 13, 11, 'Oficina');
        p.door('automatica 34 5 w2 | automatica 34 17 w2 | automatica 41 15 w2 | porta 5 19 | automatica 16 19 w2 | automatica 28 19 w2 | porta 10 24 | porta 22 24 | garagem 37 29 w4 | garagem 43 29 w4 | automatica 5 29 w2 | janela 5 0 w5 | janela 15 0 w5 | janela 25 0 w5 | janela 0 7 w4 | janela 13 29 w4 | janela 49 5 w4 | janela 49 19 w4 | escada 1 15 up | escada 32 1 up');
        p.put('esteira 3 5 w9 | esteira 12 5 w9 | esteira 21 5 w9 | esteira 30 5 r1 w9 | esteira 21 13 r2 w9 | esteira 12 13 r2 w9 | esteira 3 13 r2 w9').rep(6, 4, 0, 'braco-robotico 5 3 | braco-robotico 8 14.2 r2').put('braco-robotico 4 6.2 r2 | braco-robotico 7.6 6.2 r2 | braco-robotico 11 6.2 r2 | braco-robotico 17.6 6.2 r2 | braco-robotico 4 11 | braco-robotico 7.6 11 | braco-robotico 11 11 | braco-robotico 18.4 11');
        p.put('prensa 13.4 8 | prensa 21 8 | mecha 25 8 | tubulacao 5 9 w6 t1 | caixa 4 5 | caixa 9 5 t1 | motor 13 5 | motor 18 5 | drone-desligado 23 5 | drone-desligado 27 5 | drone-desligado 25 13 | motor 19 13 | caixa-metal 11 13 t1 | caixa-metal 5 13 | console 1 9 r3 w3 | cadeira 2 10 r1 t3 | console 17.4 9 w3 t1 | cadeira 18.4 10 r2 t3 | terminal 31 14 | painel-eletrico 1 1 | painel-eletrico 2 1 | botijao 1 3 | botijao 1 4 t1 | barril 33 12 t1 | barril 33 13 | faixa-perigo 3 4 w2 | faixa-perigo 3 17.4 w14 | faixa-perigo 17 17.4 w14 | emergencia 1 6 | emergencia 33 9 | camera 33 18 | solda 28 1 | bancada 23 1 w4');
        p.rep(3, 0, 4, 'estante 36 2 w5 t1 | estante 43 2 w5 t1').put('pilha-caixas 36 4 | pilha-caixas 39 4 | pilha-caixas 44 4 | caixa 47 4 t1 | caixa 47 5 | pilha-caixas 37 8 | conteiner 43 7.4 r1 t2 | pilha-caixas 36 12 | caixa-metal 39 13 t1 | caixa-metal 40 13 | conteiner 45 12 r1 t1 | empilhadeira 41 8 | barril-toxico 48 1');
        p.put('caminhao 36 17 t0 | van 44 24 t3 | pilha-caixas 41 18 | caixa 40 21 | caixa 41 21 t1 | empilhadeira 43 20 r1 | guindaste 46 16 | conteiner 41 23 t4 | mesa-computador 47 27 r1 t2 | cadeira 46 27.5 r3 t3 | faixa-perigo 37 28 w4 | faixa-perigo 43 28 w4 | combustivel 47 22 w2 h2');
        p.rep(2, 2, 0, 'guarda-roupa 1 20 t1 | guarda-roupa 6 20 t1').put('banco 2 23 | banco 5 23 | chuveiro 1 28 r2 | chuveiro 2 28 r2 | chuveiro 3 28 r2 | biombo 4 27 r1 w2 | vaso-sanitario 8 28 r2 | vaso-sanitario 9 28 r2 | pia 9 21 r1 | pia 9 22 r1 | mochila 8 23 t1');
        p.rep(2, 5, 0, 'mesa 12 23 w4 t2 | banco 12 22 | banco 14 22 | banco 12 24 r2 | banco 14 24 r2').put('venda 11 20 | venda 12 20 t1 | geladeira 21 20 | fogao 20 20 | pia 19 20 | mesa 13 27 w4 t2 | banco 13 26 | banco 15 26 | televisao 19 28 r2 | lixeira 11 28 | planta 21 28');
        p.put('mecha 24 21 r2 | solda 23 28 r2 | bancada 25 28 w4 r2 | braco-robotico 28 22 | motor 31 21 | motor 32 21 r1 | sucata 31 25 w3 h3 | estante 33 21 r1 w3 t1 | pneus 23 26 | botijao 30 28 | cabos 27 25 w3 | lampada 28 26');
        p.light('7 5 6 fria .65 | 17 5 6 fria .65 | 27 5 6 fria .65 | 7 13 6 fogo .5 | 17 13 6 fogo .5 | 27 13 6 fogo .5 | 41 4 6 fria .6 | 41 11 6 fria .55 | 38 22 6 fria .6 | 45 22 6 fria .6 | 5 24 5 fria .65 | 16 24 6 quente .7 | 28 24 6 quente .65');
        return p.entry('6 28 Entrada dos operários | 39 28 Doca');
      }], ['Passarelas', () => {
        const p = plan(50, 30);
        p.room('gA', 0, 0, 35, 20).fill('.', 3, 3, 29, 14).room('fG', 0, 0, 11, 9, 'Controle').fill('A', 0, 0, 11, 1).fill('A', 0, 0, 1, 9).fill('g', 15, 3, 2, 14).fill('g', 25, 3, 2, 14).room('hA', 34, 0, 16, 11, 'Escritórios').room('iA', 34, 10, 16, 10, 'Gerência');
        p.door('automatica 10 1 | automatica 5 8 | porta 34 5 | porta 34 14 locked | porta 42 10 | escada 1 15 down | escada 32 1 down | janela 38 0 w4 | janela 44 0 w4 | janela 49 13 w4 | janela 38 19 w5 | janela 2 0 w4');
        p.put('console 1 6.8 w4 r2 | console 6 6.8 w3 r2 t1 | cadeira 2.5 5.8 t3 | cadeira 7 5.8 t3 | rack 1 1 w4 | tela 6 1 w4 | mesa-computador 1 3 r3 t2 | painel-eletrico 9 3 r1 | planta 9 5');
        p.rep(3, 4.4, 0, 'mesa-computador 36 2 t1 | cadeira 36.5 3 r2 t3 | mesa-computador 36 6 t1 | cadeira 36.5 7 r2 t3').put('arquivo 48 1 | arquivo 48 2 r1 | impressora 48 8 r1 | planta 35 9 | bebedouro 35 1 | estante 44 9 w3 r2');
        p.put('mesa 40 14 w3 t1 | cadeira 41 13 t3 | poltrona 40 16 r2 t1 | poltrona 42 16 r2 t1 | tapete 38 12.6 w7 h5 t0 | cofre 48 18 r2 | estante 45 11 w3 | bebidas 36 11 w3 | sofa 35 16 r3 w3 t1 | planta 48 11 | arma 41 14');
        p.put('caixa-metal 13 1 t1 | caixa-metal 14 1 | caixa 20 18 t1 | barril 21 18 | valvula 23 18 r2 | tubulacao 24 18 w6 | holofote 3 18 r2 | holofote 29 1 | emergencia 15 9 | emergencia 26 9 | cabos 18 1 w4 | camera 12 18 r2 | arma 30 18 | sangue 25 12');
        p.light('5 4 5 ciano .7 | 16 9 5 fogo .45 | 26 9 5 fogo .45 | 41 5 6 fria .7 | 42 15 5 quente .7 | 10 18 5 fria .4 | 28 18 5 fria .4 | 22 1.8 5 fria .4');
        return p;
      }]]
    },
    {
      id: 'dados', name: 'Centro de dados', env: 'Cidade', use: 'Infiltração, fuga', dark: 0.5, words: 'servidor computador hacker nuvem',
      about: 'Corredores de servidores, refrigeração e uma sala segura para o que não pode ir para a rede.',
      floors: [['Térreo', () => {
        const p = plan(30, 24);
        p.room('fB', 0, 0, 30, 24).room('gB', 8, 0, 15, 17, 'Servidores').room('dA', 0, 0, 9, 9, 'Recepção').room('hA', 0, 8, 9, 9, 'Operação').room('fB', 22, 0, 8, 10, 'Refrigeração').room('fB', 22, 9, 8, 8, 'Sala segura').room('aA', 0, 16, 12, 8, 'Energia').room('hA', 11, 16, 10, 8, 'Descanso').room('aA', 20, 16, 10, 8, 'Carga');
        p.fill('G', 8, 9, 1, 7);
        p.door('automatica 0 4 w2 r1 | blindada 8 4 w2 locked | porta 4 8 | automatica 8 12 locked | automatica 22 4 | blindada 22 12 w2 locked | porta 5 16 | porta 15 16 | automatica 20 19 w2 | porta 11 20 | garagem 24 23 w4 | janela 2 0 w4 | janela 0 11 w3 | janela 14 23 w4');
        p.rep(5, 0, 3, 'rack 10 2 w5 | rack 16 2 w5').rep(2, 6, 0, 'cabos 11 3.4 w3 | cabos 11 9.4 w3').put('emergencia 9 1 | emergencia 21 1 | camera 9 15 r2 | camera 21 15 r2 | terminal 15 5 | terminal 15 11 | caixa-metal 21 8 t1 | drone-desligado 15 8');
        p.put('balcao 5 3 r1 w4 t2 | cadeira 6 4.5 r1 t3 | mesa-computador 7 2 r1 t2 | sofa 1 1 w3 t3 | planta 7 1 | planta 1 7 | catraca 3 7 | bebedouro 5 1');
        p.put('console 1 9 w3 | tela 5 9 w3 | mesa-computador 2 12 t3 | cadeira 2.5 13 r2 t3 | mesa-computador 5 12 t3 | cadeira 5.5 13 r2 t3 | cadeira 2 10 r2 t3 | arquivo 1 15 r2 | planta 7 15 | impressora 7 14 r1');
        p.put('exaustor 23 1 w4 h2 | exaustor 27 1 w2 h2 | tubulacao 24 4 w5 t2 | valvula 28 5 | tubulacao 25 5 r1 w4 t2 | tubulacao 27 6 r1 w3 t0 | tanque 23 7 w1.6 h1.6 | botijao 28 8 t2 | painel-eletrico 23 6 r3');
        p.put('nucleo 25 12 w2.4 h2.4 t1 | rack 28 10 r1 w3 | rack 28 13 r1 w3 | cofre 23 10 | cofre 24 10 | terminal 23 15 r2 | console 24 15 w3 r2 t1 | emergencia 27 10 | faixa-perigo 23 11 r1 w4');
        p.put('gerador 1 18 | gerador 4 18 | gerador 7 18 t2 | painel-eletrico 1 17 | painel-eletrico 2 17 | painel-eletrico 3 17 | combustivel 1 21 w2 h2 | cabos 4 20.4 w4 | bancada 5 22 w3 r2 | caixa-metal 9 22 t1 | caixa-metal 10 22');
        p.put('sofa 12 17 w3 t1 | mesa 12.6 18.4 w2 | televisao 12 22 r2 | venda 19 17 | geladeira 18 17 | mesa-redonda 16 19 t2 | cadeira 15 19.5 r3 t1 | cadeira 18 19.5 r1 t1 | beliche 19 21 r2 t2 | planta 18 22');
        p.put('pilha-caixas 27 17 | caixa 26 17 t1 | caixa-metal 21 17 | caixa-metal 22 17 t2 | rack 28 20 r1 w2 | empilhadeira 22 21 r3 | faixa-perigo 24 22 w4 | caixa 21 22');
        p.light('12.5 4.5 5 ciano .65 | 18.5 4.5 5 ciano .65 | 12.5 12 5 ciano .6 | 18.5 12 5 ciano .6 | 4 4 5 fria .8 | 4.5 12 5 quente .55 | 26 4.5 4 fria .5 | 26 13 4 vermelha .55 | 6 20 5 fogo .45 | 16 20 4 quente .7 | 25 20 5 fria .6');
        return p.entry('1 5 Recepção | 25 22 Carga');
      }]]
    },
    {
      id: 'usina', name: 'Usina', env: 'Indústria', use: 'Chefe, exploração', dark: 0.55, words: 'nuclear energia éter núcleo radiação',
      about: 'O núcleo no meio e tudo o que ele exige em volta: turbinas, resfriamento, descontaminação e controle.',
      floors: [['Térreo', () => {
        const p = plan(40, 40);
        p.room('aB', 0, 0, 40, 40).octagon('fB', 20, 19, 10.5, 14.5, 'Núcleo').octagon('s', 20, 19, 4.6, 6.4).octagon('g', 20, 19, 2.6, 3.6);
        p.room('fB', 0, 0, 14, 12, 'Turbinas').room('fB', 26, 0, 14, 12, 'Resfriamento').room('dB', 0, 27, 14, 13, 'Descontaminação').room('aB', 26, 27, 14, 13, 'Carga').room('dA', 13, 30, 14, 10, 'Recepção').name('Acesso', 14, 1, 12, 6).fill('p', 28, 6, 10, 4);
        p.fill('A', 7, 28, 1, 11).fill('g', 19, 13, 2, 4).fill('g', 19, 21, 2, 4).fill('f', 19, 29, 2, 1);
        p.door('automatica 19 39 w2 | automatica 13 34 w2 | porta 26 34 locked | blindada 9 18 w2 locked | blindada 30 18 w2 locked | blindada 19 8 w2 | blindada 19 30 w2 locked | automatica 7 30 w2 | automatica 7 36 w2 | porta 4 27 locked | porta 13 9 | porta 26 9 | automatica 32 27 w2 | garagem 31 39 w4 | janela 15 39 w3 | janela 22 39 w3 | janela 4 0 w4 | janela 30 0 w4 | elevador 14 1 | escada 24 1 up | escada 17 1 r1 down');
        p.put('nucleo 18.5 17.5 w3 h3 t0 | tubulacao 12 18.6 w4 t2 | tubulacao 24 18.6 w4 t2 | console 13 13 w2 a315 | console 25 13.6 w2 a45 t1 | console 13.8 23.6 w2 a225 t2 | console 25 24 w2 a135 | emergencia 15 11 | emergencia 24 11 | emergencia 16 26 | emergencia 23 26 | faixa-perigo 18 11 w4 | faixa-perigo 18 26 w4 | cristal-eter 14 20 | cristal-eter 25 17 t1');
        p.put('gerador 2 2 | gerador 2 5 | gerador 2 8 | tubulacao 4 2.4 w5 t1 | tubulacao 4 5.4 w5 t1 | tubulacao 4 8.4 w5 t1 | exaustor 9 2 w3 h3 | exaustor 9 6 w3 h3 | painel-eletrico 12 1 | painel-eletrico 11 1 | valvula 8 1 t1 | terminal 12 10 r2 | botijao 1 10 | barril 1 1 t1');
        p.put('caixa-dagua 27 1 w3 h3 t1 | caixa-dagua 31 1 w3 h3 t1 | caixa-dagua 35 1 w3 h3 t1 | tubulacao 28 4.6 w9 t2 | valvula 38 5 r1 t2 | tubulacao 37 6 r1 w4 t2 | terminal 27 10 r2 | comporta 31 9.6 w3');
        p.rep(4, 1.2, 0, 'chuveiro 8.2 28').put('biombo 9 32 w3 t0 | guarda-roupa 9 38 r2 t1 | guarda-roupa 11 38 r2 t1 | banco 9 36 | lavatorio 12 33 r1 | barril-toxico 1 28 | barril-toxico 2 28 | barril-toxico 1 29 | guarda-roupa 1 32 r3 t1 | guarda-roupa 1 34 r3 t1 | guarda-roupa 1 36 r3 t1 | banco 4 34 r1 | pia 5 38 r2 | pia 4 38 r2 | cama-hospitalar 5 28 | soro 6 28 | remedios 1 38 r2 | emergencia 6 34');
        p.put('balcao 17 34 w6 t2 | cadeira 18 33 t3 | cadeira 21 33 t3 | mesa-computador 19 32 t2 | catraca 16 34 | catraca 23.4 34 | sofa 14 36 w3 r3 t3 | sofa 25 36 w3 r1 t3 | planta 14 31 | planta 25 31 | tela 16 31 w2 | venda 24 31 t2 | bebedouro 23 31');
        p.put('caminhao 28 29 t0 | pilha-caixas 34 29 | pilha-caixas 36 29 | caixa-metal 34 32 t1 | caixa-metal 35 32 | empilhadeira 34 35 | conteiner 37 32 t1 | barril-toxico 38 37 | barril-toxico 37 37 | faixa-perigo 31 38 w4 | cofre 38 28');
        p.put('banco 1 14 r3 | banco 1 22 r3 | tubulacao 1 16 r1 w5 t2 | valvula 2 18 | caixa-metal 7 13 t1 | caixa-metal 7 25 | rack 38 14 r1 w4 | painel-eletrico 38 20 r1 | painel-eletrico 38 21 r1 | bancada 38 23 r1 w3 | camera 8 13 | camera 31 25 r2');
        p.light('20 19 11 ciano .85 | 6 6 6 fogo .55 | 33 5 6 ciano .55 | 4 32 5 fria .6 | 10 33 5 fria .7 | 20 35 6 fria .8 | 33 33 6 fria .6 | 5 19 5 vermelha .4 | 35 19 5 vermelha .4 | 20 4 6 fria .65');
        return p.entry('20 38 Entrada | 33 38 Doca de carga');
      }], ['Controle', () => {
        const p = plan(40, 40);
        p.room('aB', 0, 0, 40, 40).octagon('gB', 20, 19, 10.5, 14.5).octagon('.', 20, 19, 6.6, 9.2).room('fB', 8, 0, 24, 9, 'Sala de controle').room('eB', 0, 0, 9, 18, 'Laboratório').room('hB', 31, 0, 9, 18, 'Escritórios').room('iA', 0, 27, 14, 13, 'Alojamento').room('dA', 26, 27, 14, 13, 'Refeitório').room('hA', 13, 30, 14, 10, 'Diretoria').fill('G', 15, 8, 10, 1).fill('g', 19, 29, 2, 1);
        p.door('automatica 13 8 | automatica 26 8 | porta 8 4 | porta 31 4 | porta 4 17 | porta 35 17 | blindada 9 19 w2 | blindada 30 19 w2 | porta 6 27 | automatica 32 27 w2 | porta 19 30 w2 locked | janela 17 39 w6 | janela 3 39 w5 | janela 31 39 w5 | janela 0 5 w5 | janela 39 5 w5 | janela 12 0 w3 | elevador 14 1 | escada 24 1 down');
        p.put('console 16 6.6 w4 r2 | console 20 6.6 w4 r2 t1 | cadeira 17.5 5.6 t3 | cadeira 21.5 5.6 t3 | console 9 5 r3 w3 t2 | cadeira 10 5.5 r1 t3 | console 30 5 r1 w3 | cadeira 29 5.5 r3 t3 | tela 17 1 w6 | rack 11 1 w2 | rack 27 1 w3 | holoprojetor 19.5 3 t0 | terminal 27 7 r2 | painel-eletrico 30 1 | planta 9 1 | emergencia 12 7 | emergencia 28 7');
        p.put('reagentes 1 1 w4 | centrifuga 6 1 | microscopio 7 1 | bancada 2 5 w4 | bancada 2 8 w4 | cadeira 3 6 r2 t3 | cadeira 3 9 r2 t3 | contencao 1 11 w2 h2 | tanque 5 11 w1.6 h1.6 t2 | lavatorio 7 14 r1 | cristal-eter 6 5 | amostras 7 8 | botijao 1 16 | botijao 2 16 t2');
        p.rep(3, 0, 4, 'mesa-computador 33 3 t1 | cadeira 33.5 4 r2 t3 | mesa-computador 36 3 t1 | cadeira 36.5 4 r2 t3').put('arquivo 38 1 | arquivo 37 1 | impressora 32 1 | planta 38 16 | planta 32 16 | bebedouro 32 14 r3');
        p.rep(4, 2.6, 0, 'beliche 2 28').rep(3, 2.6, 0, 'beliche 2 37 r2 t1').put('guarda-roupa 11 28 | guarda-roupa 10 38 r2 | mesa-redonda 5 32 | cadeira 4 32.5 r3 t2 | cadeira 7 32.5 r1 t2 | sofa 11 32 w3 r1 t2 | tapete 4 34.4 w4 h1.8 t2');
        p.rep(2, 5, 0, 'mesa 28 31 w4 t2 | banco 28 30 | banco 30 30 | banco 28 32 r2 | banco 30 32 r2').put('fogao 27 28 | pia 28 28 | geladeira 29 28 | venda 37 28 | venda 38 28 t1 | mesa-redonda 29 35 t2 | mesa-redonda 34 35 t2 | banqueta 28 35.5 t1 | banqueta 31 35.5 t1 | banqueta 33 35.5 t1 | banqueta 36 35.5 t1 | planta 38 38 | lixeira 27 38');
        p.put('mesa 18 35 w4 h1.6 t3 | cadeira 19.5 36.8 r2 t0 | poltrona 18 33 t3 | poltrona 21 33 t3 | tapete 16 32.6 w8 h5 t1 | estante 14 31 r3 w4 | cofre 25 31 | planta 14 38 | planta 25 38 | sofa 25 33 r1 w3 t3');
        p.put('emergencia 11 17 | emergencia 28 17 | emergencia 11 21 | emergencia 28 21 | holofote 20 10 | banco 1 19 r3 | banco 38 19 r1 | planta 1 25 | planta 38 25 | caixa-metal 4 25 t1 | caixa-metal 35 25');
        p.light('20 4 8 ciano .7 | 4 6 5 fria .75 | 4 13 5 verde .5 | 35 6 5 fria .65 | 35 13 5 fria .6 | 20 19 11 ciano .55 | 7 33 6 quente .6 | 33 33 6 quente .7 | 20 35 5 quente .65 | 4 22 4 fria .5 | 36 22 4 fria .5');
        return p;
      }], ['Subsolo', () => {
        const p = plan(40, 40, 'F');
        p.octagon('aB', 20, 19, 12.5, 17.5).octagon('fB', 20, 19, 7.5, 10.4, 'Base do núcleo').octagon('q', 20, 19, 3.4, 4.6);
        p.room('aB', 13, 0, 14, 8, 'Acesso').room('fB', 0, 12, 9, 14, 'Bombas').room('fB', 31, 12, 9, 14, 'Rejeitos').room('aB', 12, 30, 16, 10, 'Manutenção').fill('r', 33, 18, 5, 5);
        p.door('escada 17 1 r1 up | automatica 19 7 w2 | blindada 8 18 w2 | blindada 31 15 locked | automatica 19 30 w2 | blindada 19 11 w2 locked | blindada 19 26 w2 open | escada-mao 26 36 down');
        p.put('nucleo 18.5 17.5 w3 h3 t2 | tubulacao 13 18.6 w3 t1 | tubulacao 24 18.6 w3 t1 | emergencia 16 15 | emergencia 23 15 | emergencia 16 23 | emergencia 23 23 | valvula 15 17 | valvula 24 21 t1 | explosao 22 22');
        p.put('gerador 1 13 | gerador 1 16 | gerador 1 19 | gerador 1 22 t2 | tubulacao 3 13.4 w4 t2 | tubulacao 3 16.4 w5 t2 | tubulacao 3 19.4 w4 t2 | tubulacao 3 22.4 w4 t2 | valvula 6 14.6 t2 | valvula 6 21 t2 | motor 5 24 | motor 6 24 | terminal 7 13 r1');
        p.put('barril-toxico 32 13 | barril-toxico 33 13 | barril-toxico 34 13 | barril-toxico 38 13 | barril-toxico 38 14 | barril-toxico 32 24 | barril-toxico 33 24 | barril-toxico 35 20 a40 | barril-toxico 36.4 19 a80 | contencao 36 24 w2 h1 | gosma 37 16 | corpo 34 16 a70 t2 | cogumelos 38 24');
        p.put('bancada 13 31 w4 | solda 17 31 | estante 13 38 w4 r2 t1 | sucata 24 32 w3 h2 | caixa 18 37 | caixa 19 37 t1 | pilha-caixas 21 36 | rack 13 34 r3 w3 | lampada 20 34 | cadeira 15 32.4 r2 t4 | drone-desligado 17 35');
        p.put('caixa-metal 14 5 t1 | caixa-metal 14 6 | rack 25 1 r1 w4 | painel-eletrico 23 1 | painel-eletrico 24 1 | cabos 21 3 w3 | tubulacao 15 8 w4 t0 | tubulacao 21 8 w4 t0 | tubulacao 15 29 w4 t0 | tubulacao 21 29 w4 t0 | caixa 29 20 | caixa 10 20 t1 | sangue 28 22 | pedra 27 26');
        p.light('20 19 9 fogo .8 | 20 4 5 fria .55 | 4.5 18.5 6 ciano .55 | 35 19 6 verde .7 | 20 35 6 quente .5 | 11 14 4 vermelha .4 | 29 24 4 vermelha .4');
        return p;
      }, -1]]
    },
    {
      id: 'torre', name: 'Torre', env: 'Cidade', use: 'Infiltração, chefe', dark: 0.4, words: 'megacorporação prédio arranha-céu escritório',
      about: 'Cinco andares em volta do mesmo miolo de escadas e elevadores: saguão, escritórios, laboratório, diretoria e terraço.',
      floors: (() => {
        // o miolo é igual em todos; a escada que sobe de um andar é a que desce no de cima
        const core = (p, f) => p.room('dA', 11, 11, 8, 8).door('automatica 14 18 w2 | automatica 14 11 w2 | elevador 12 16 | elevador 16 16' + (f < 4 ? ' | escada ' + (f % 2 ? 16 : 12) + ' 12 up' : '') + (f ? ' | escada ' + (f % 2 ? 12 : 16) + ' 12 down' : '')).light('15 15 4 fria .7');
        const glass = 'janela 12 0 w6 | janela 22 0 w5 | janela 0 13 w5 | janela 0 21 w5 | janela 29 4 w5 | janela 29 13 w5 | janela 29 21 w5';
        return [['Saguão', () => {
          const p = plan(30, 30);
          p.room('dA', 0, 0, 30, 30).fill('G', 2, 29, 10, 1).fill('G', 18, 29, 10, 1).room('fA', 0, 0, 10, 10, 'Vigilância').room('eA', 20, 0, 10, 10, 'Banheiros').room('aA', 9, 0, 12, 7, 'Carga').name('Saguão', 2, 20, 26, 8);
          core(p, 0).door('automatica 14 29 w2 | porta 9 8 locked | porta 20 8 | garagem 13 0 w4 | automatica 14 6 w2 | janela 0 13 w5 | janela 0 21 w5 | janela 29 13 w5 | janela 29 21 w5');
          p.fill('A', 25, 1, 1, 8).door('porta 25 7');
          p.put('balcao 11 21 w3 t2 | balcao 16 21 w3 t2 | mesa-computador 11 20 t2 | mesa-computador 17 20 t2 | cadeira 12 19.2 t3 | cadeira 17 19.2 t3 | catraca 11 23 | catraca 13 23 | catraca 16 23 | catraca 18 23 | holoprojetor 14 24 t0 | tapete 12 25 w6 h3 t1 | camera 14 19 | planta 1 28 | planta 28 28 | planta 10 28 | planta 19 28');
          p.put('sofa 2 22 w4 t3 | sofa 2 26 w4 r2 t3 | mesa 3 24 w2 t3 | poltrona 7 23 r1 t3 | poltrona 7 25 r1 t3 | tapete 2 23 w5 h3 t1 | sofa 24 22 w4 t3 | sofa 24 26 w4 r2 t3 | mesa 25 24 w2 t3 | poltrona 22 23 r3 t3 | poltrona 22 25 r3 t3 | tapete 23 23 w5 h3 t1 | fonte 4 14 | planta 2 12 | planta 8 12 | planta 2 18 | planta 8 18 | estatua 24 14 t0 | planta 21 12 | planta 27 12 | tela 1 19 w3 r3 t1 | neon 28 19 r1 t1');
          p.put('console 1 1 w5 | console 1 3 r3 w3 t1 | cadeira 2 2 r2 t3 | cadeira 4 2 r2 t3 | rack 7 1 w2 | arquivo 8 3 r1 | cofre 8 4 r1 | suporte-armas 1 8 w3 r2 | mesa 4 5 w3 t3 | cadeira 5 6 r2 t3 | cadeira 4 4.1 t3');
          p.put('vaso-sanitario 21 1 | vaso-sanitario 23 1 | biombo 22 1 r1 w2 t0 | pia 21 5 r3 | pia 21 6 r3 | vaso-sanitario 26 1 | vaso-sanitario 28 1 | biombo 27 1 r1 w2 t0 | pia 28 5 r1 | pia 28 6 r1 | lavatorio 24 4 r1 | planta 28 8');
          p.put('van 13 1 t0 | pilha-caixas 10 1 | caixa 10 3 t1 | caixa-metal 19 1 | caixa-metal 19 2 t1 | caixa 18 1 | empilhadeira 17 3 | lixeira 10 5');
          p.light('5 24 6 quente .7 | 25 24 6 quente .7 | 15 26 6 fria .8 | 15 21 5 fria .7 | 5 15 5 fria .65 | 25 15 5 fria .65 | 5 5 5 ciano .6 | 23 5 4 fria .65 | 27 5 4 fria .65 | 15 3.5 5 fria .55 | 15 9 4 fria .5');
          return p.entry('14 28 Entrada | 15 2 Carga');
        }], ['Escritórios', () => {
          const p = plan(30, 30);
          p.room('hA', 0, 0, 30, 30).room('hG', 0, 0, 11, 9, 'Reunião 1').room('hG', 19, 0, 11, 9, 'Reunião 2').fill('A', 0, 0, 30, 1).fill('A', 0, 0, 1, 9).fill('A', 29, 0, 1, 9).room('dA', 19, 20, 11, 10, 'Copa').name('Baias', 1, 20, 18, 9);
          core(p, 1).door(glass + ' | janela 3 0 w5 | janela 0 4 w5 | automatica 7 8 | automatica 22 8 | automatica 19 23 | janela 3 29 w5 | janela 11 29 w5 | janela 22 29 w5');
          p.fill('H', 2, 24, 13, 1); for (let i = 0; i <= 3; i++) p.fill('H', 2 + i * 4, 22, 1, 5);
          p.rep(3, 4, 0, 'mesa-computador 3 23 r2 t1 | cadeira 3.5 22 t3 | mesa-computador 3 25 t3 | cadeira 3.5 26 r2 t3 | arquivo 5 23 r2');
          p.fill('H', 23, 15, 5, 1).put('mesa-computador 24 14 r2 t1 | cadeira 24.5 13 t3 | mesa-computador 26 14 r2 t1 | cadeira 26.5 13 t3 | mesa-computador 24 16 t3 | cadeira 24.5 17 r2 t3 | mesa-computador 26 16 t3 | cadeira 26.5 17 r2 t3 | impressora 21 12 | impressora 22 12 | bebedouro 23 11');
          p.put('mesa-reuniao 3 4 w5 h2 | cadeira 4 3 t3 | cadeira 6 3 t3 | cadeira 4 6 r2 t3 | cadeira 6 6 r2 t3 | cadeira 2 4.5 r3 t3 | cadeira 8 4.5 r1 t3 | tela 3 1 w5 | planta 1 7 | mesa-reuniao 22 4 w5 h2 | cadeira 23 3 t3 | cadeira 25 3 t3 | cadeira 23 6 r2 t3 | cadeira 25 6 r2 t3 | cadeira 21 4.5 r3 t3 | cadeira 27 4.5 r1 t3 | tela 22 1 w5 t2 | planta 28 7');
          p.put('sofa 2 12 w3 t3 | mesa 2.5 13.4 w2 t3 | poltrona 1 15 r3 t3 | poltrona 6 13 r1 t3 | tapete 2 13 w4 h3 t1 | estante 1 18 r3 w3 t0 | planta 9 11 | planta 9 19 | planta 20 19 | planta 1 28 | venda 17 28 r2 | lixeira 18 28 | sofa 13 1 w4 t3 | planta 12 1 | planta 17 1 | arquivo 12 9 | arquivo 13 9 | arquivo 17 9');
          p.put('geladeira 20 21 | fogao 21 21 | pia 22 21 | balcao 24 21 w4 t2 | mesa-redonda 21 25 t2 | cadeira 20 25.5 r3 t1 | cadeira 23 25.5 r1 t1 | mesa-redonda 26 25 t2 | cadeira 25 25.5 r3 t2 | cadeira 28 25.5 r1 t2 | televisao 23 28 r2 | planta 28 28');
          p.light('5 4.5 5 fria .7 | 24.5 4.5 5 fria .7 | 15 5 5 fria .6 | 4 14 5 quente .6 | 25 15 5 fria .7 | 5 24.5 5 fria .7 | 12 24.5 5 fria .7 | 24.5 25 5 quente .75 | 15 20 4 fria .5');
          return p;
        }], ['Laboratório', () => {
          const p = plan(30, 30);
          p.room('eA', 0, 0, 30, 30).room('fB', 0, 0, 12, 10, 'Contenção').room('eB', 18, 0, 12, 10, 'Implantes').room('gB', 20, 19, 10, 11, 'Servidores').name('Bancadas', 1, 20, 18, 9).fill('G', 1, 6, 10, 1);
          core(p, 2).door(glass + ' | blindada 8 9 locked | automatica 21 9 | porta 20 22 locked | cela 3 6 locked | cela 8 6 open | janela 3 29 w5 | janela 11 29 w5');
          p.fill('B', 5, 1, 1, 5).put('contencao 1 1 w2 h2 | gosma 3 3 w2 h2 | casulo 9 1 | casulo 7 2 a20 | sangue 8 4 | corpo 9 4 r0 t1 | console 5 7 w3 | cadeira 6 8 r2 t3 | terminal 10 7 r1 | emergencia 1 8');
          p.put('cadeira-implante 22 3 | braco-robotico 24 3 | cadeira-implante 26 3 | reagentes 19 1 w3 | estacao-medica 24 1 | remedios 28 1 | pia 28 6 r1 | lavatorio 28 7 r1 | monitor 22 6 | soro 26 6 | biombo 21 5 r1 w3 t0');
          p.rep(2, 0, 4, 'bancada 2 21 w5 | bancada 10 21 w5 | cadeira 3 22 r2 t3 | cadeira 5 22 r2 t3 | cadeira 11 22 r2 t3 | cadeira 13 22 r2 t3').put('microscopio 1 28 r2 | centrifuga 2 28 r2 | centrifuga 3 28 r2 | amostras 8 28 r2 | reagentes 9 28 w2 r2 | tanque 17 26 w2 h2 t0 | tanque 17 23 w2 h2 t2 | botijao 16 28 | botijao 17 28.2 t1 | tanque-quebrado 24 14 | drone-desligado 23 12 | bancada 28 12 r1 w4 | cadeira 27 13 r3 t3');
          p.put('capsula-dormir 1 12 | criogenica 1 14 | criogenica 1 16 | criogenica 3 12 | criogenica 5 12 | console 4 17 w3 | cadeira 5 18 r2 t3 | planta 9 11 | planta 9 19 | barril-toxico 13 1 | barril-toxico 16 1 | caixa-metal 13 8 t3 | caixa-metal 14 8');
          p.rep(2, 0, 3, 'rack 22 21 w6').put('painel-eletrico 21 20 | nucleo 27 27 w1.6 h1.6 t1 | console 22 28 w3 r2 | cadeira 23 27 t3');
          p.light('3 3 4 verde .6 | 8 3 4 roxa .6 | 6 8 4 fria .5 | 24 5 6 fria .85 | 5 23 5 fria .75 | 13 23 5 fria .75 | 9 27 5 fria .6 | 25 24.5 5 ciano .65 | 25 14 5 verde .5 | 4 14.5 5 ciano .55 | 15 5 4 fria .6');
          return p;
        }], ['Diretoria', () => {
          const p = plan(30, 30);
          p.room('hA', 0, 0, 30, 30).room('iA', 0, 20, 19, 10, 'Presidência').room('iA', 18, 20, 12, 10, 'Bar privado').room('hG', 0, 0, 12, 10, 'Conselho').fill('A', 0, 0, 12, 1).fill('A', 0, 0, 1, 10).room('iA', 18, 0, 12, 10, 'Suíte').room('fB', 0, 9, 8, 6, 'Cofre');
          core(p, 3).door('janela 3 0 w6 | janela 21 0 w5 | janela 29 3 w5 | janela 29 13 w5 | janela 29 22 w5 | janela 0 22 w5 | janela 0 3 w4 | janela 3 29 w5 | janela 11 29 w5 | janela 21 29 w6 | blindada 9 20 locked | porta 22 20 | automatica 11 5 w2 | porta 22 9 locked | blindada 7 11 locked | porta 18 25');
          p.put('mesa 7 25 w5 h2 t1 | cadeira 9 27.4 r2 t0 | poltrona 7 23 t0 | poltrona 10 23 t0 | tapete 5 22 w9 h6 t0 | estante 1 21 w5 | estante 13 21 w4 | cofre 1 28 r2 | bandeira 2 25 t3 r3 | planta 1 27 | planta 17 28 | sofa 1 22.4 r3 w3 t0 | estatua 15 26 t3 | bebidas 11 21 w2 | televisao 6 21');
          p.put('balcao 23 23 w5 t1 | bebidas 23 21 w5 | banqueta 23 24 t3 | banqueta 25 24 t3 | banqueta 27 24 t3 | sinuca 21 26 | jukebox 28 21 | mesa-redonda 26 26 t3 | poltrona 25 26.5 r3 t4 | poltrona 28 26.5 r1 t4 | planta 28 28 | planta 19 28');
          p.put('mesa-reuniao 2 4 w7 h3 | cadeira 3 3 t0 | cadeira 5 3 t0 | cadeira 7 3 t0 | cadeira 3 7 r2 t0 | cadeira 5 7 r2 t0 | cadeira 7 7 r2 t0 | cadeira 1 5 r3 t0 | tela 3 1 w5 | planta 10 1 | planta 10 8 | holoprojetor 4.5 4.5 t2');
          p.put('cama 24 1 w3 h3 t3 | guarda-roupa 19 1 | guarda-roupa 21 1 | tapete 23 4.4 w5 h3 t3 | poltrona 28 5 r1 t4 | televisao 24 8 r2 | planta 28 1 | planta 28 8 | mala 20 4 | chuveiro 19 6 | vaso-sanitario 19 8 r3 | biombo 21 6 r1 w3 t1');
          p.put('cofre 1 10 | cofre 2 10 | cofre 3 10 | cofre 4 10 | cronos 5 12 | bau 1 13 r2 | bau 2 13 r2 | suporte-armas 4 13 w2 r2 | terminal 6 10 | mesa-computador 22 13 t0 | cadeira 22.5 12 t3 | sofa 25 11 w3 t0 | sofa 25 16 w3 r2 t0 | mesa 25.4 13.4 w2 t1 | planta 28 11 | planta 28 17 | arquivo 20 12 | camera 9 19 r2 | planta 9 11 | planta 1 16 | sofa 2 16 w3 t0 | estante 12 9 w2 | planta 13 1 | planta 16 1 | tapete 13 2 w4 h6 t0');
          p.light('9.5 25 6 quente .75 | 24 24 6 rosa .6 | 5.5 5 6 fria .7 | 24 4 5 roxa .55 | 4 12 3.5 vermelha .55 | 25 14 5 quente .65 | 15 5 4 quente .6 | 5 17 4 quente .5 | 15 19.5 3 quente .4');
          return p;
        }], ['Terraço', () => {
          const p = plan(30, 30);
          p.room('aH', 0, 0, 30, 30).fill('i', 1, 20, 12, 9).fill('n', 1, 25, 5, 4).name('Pouso', 17, 18, 12, 11).name('Jardim', 1, 20, 12, 9);
          core(p, 4);
          p.put('pouso 19 19 w10 h10 | aeronave 21.5 21 t3 | emergencia 19 19 | emergencia 28 19 | emergencia 19 28 | emergencia 28 28 | exaustor 1 1 w4 h2 | exaustor 1 4 w4 h2 | exaustor 1 7 w4 h2 | caixa-dagua 7 1 w3 h3 t1 | tubulacao 5 2 w2 t0 | tubulacao 5 5 w5 t0 | antena 26 1 | antena 26 4 | antena 23 1 | gerador 19 1 t2 | gerador 19 4 | cabos 21 3 w3 | painel-eletrico 22 1 | claraboia 12 2 w5 h4 | claraboia 21 9 w6 h2');
          p.put('canteiro 1 20 w6 | canteiro 1 21.4 r1 w4 | arvore 2 26 | arbusto 4 25 t1 | arbusto 5 28 | sofa 7 22 w3 t3 | mesa 7.6 24 w2 t3 | poltrona 10 24 r1 t3 | mesa-redonda 8 26 t3 | cadeira 7 26.5 r3 t3 | cadeira 10 26.5 r1 t3 | bebidas 9 20 w3 | planta 12 28 | sacos-areia 14 28 w3 | sacos-areia 1 16 r1 w3 | holofote 1 11 r3 | holofote 28 14 r1 | arma 3 17 | drone-desligado 23 14 | caixa-metal 26 12 t2 | caixa-metal 27 12 | camera 13 19');
          p.light('23 23 7 fria .6 | 8 24 5 quente .6 | 5 5 5 fria .4 | 14.5 4 4 quente .4 | 24 6 5 vermelha .4 | 24 13 5 fria .4 | 5 14 5 fria .4');
          return p.entry('23 27 Pista de pouso');
        }]];
      })()
    },
    {
      id: 'hotel', name: 'Hotel', env: 'Cidade', use: 'Conversa, emboscada', dark: 0.6, words: 'dormir quarto pensão hospedagem',
      about: 'Recepção, lavanderia e cozinha embaixo. Nos dois andares de cima, cápsulas empilhadas e banheiros divididos.',
      floors: [['Recepção', () => {
        const p = plan(24, 18);
        p.room('iE', 0, 0, 24, 18).room('dE', 0, 0, 9, 8, 'Lavanderia').room('dE', 8, 0, 9, 8, 'Cozinha').room('hE', 16, 0, 8, 8, 'Gerência').name('Recepção', 1, 9, 18, 8);
        p.door('automatica 9 17 w2 | porta 5 7 | porta 12 7 | porta 18 7 locked | elevador 21 8 | escada 21 13 up | janela 2 17 w5 | janela 14 17 w5 | janela 0 10 w5 | janela 2 0 w4 | janela 10 0 w4');
        p.put('balcao 13 11 w5 t1 | mesa-computador 15 10 t1 | cadeira 15.5 9 t2 | arquivo 13 9 | arquivo 14 9 | tapete 7 12 w5 h4 t3 | sofa 1 9 w3 t4 | sofa 1 12 r3 w3 t4 | mesa 3 12.6 w2 t1 | poltrona 5 10 r1 t4 | planta 1 16 | planta 19 16 | planta 19 8 | venda 5 16 r2 | venda 6 16 r2 t1 | venda 7 16 r2 t2 | televisao 2 16 r2 | guarda-roupa 13 16 r2 t1 | guarda-roupa 15 16 r2 t1 | neon 9 8 t2 | bebedouro 7 8 | mala 11 14 t1 | mala 12 13');
        p.rep(5, 1, 0, 'maquina-lavar 1 1').put('maquina-lavar 1 3 r3 | maquina-lavar 1 4 r3 | mesa 3 4 w3 t2 | banco 3 5.4 | caixa 7 1 t1 | pia 7 3 r1 | biombo 7 4 r1 w2 t1');
        p.put('fogao 9 1 | fogao 10 1 | pia 11 1 | geladeira 14 1 | geladeira 15 1 | mesa-redonda 10 3.6 t2 | banqueta 9 4 t1 | banqueta 12 4 t1 | mesa-redonda 13.4 4 w1.6 h1.6 t2 | banqueta 15 4.4 t1 | lixeira 9 6');
        p.put('mesa-computador 18 3 t1 | cadeira 18.5 2 t0 | cofre 22 1 | beliche 22 4 | estante 17 1 w3 | arma 21 1 | planta 17 6');
        p.light('5 12 5 quente .7 | 10 13 5 quente .7 | 16 13 5 rosa .55 | 4 4 4.5 fria .75 | 12 4 4.5 fria .75 | 20 4 4 quente .6 | 21 11 3.5 fria .5');
        return p.entry('9 16 Entrada');
      }], ['Ala A', () => {
        const p = plan(24, 18);
        p.room('hE', 0, 0, 24, 18).room('eE', 0, 11, 9, 7, 'Banheiro').name('Cápsulas', 1, 1, 19, 9).room('eE', 8, 11, 8, 7, 'Banheiro');
        p.door('porta 5 11 | porta 11 11 | elevador 21 8 | escada 21 13 down | escada 17 13 up | janela 2 17 w4 | janela 10 17 w4 | janela 6 0 w4 | janela 14 0 w4 | janela 23 3 w3');
        p.rep(9, 2, 0, 'capsula-dormir 1 1').rep(6, 2, 0, 'capsula-dormir 4 5 | capsula-dormir 4 7 r2').put('planta 1 9 | planta 19 9 | mala 7 3.4 t1 | mala 12 9 | mochila 16 3 t1 | guarda-roupa 1 5 r3 t1 | guarda-roupa 1 7 r3 t1 | tapete 3 3 w14 h1.6 t3 | tapete 3 9.2 w14 h1.4 t3 | venda 22 1 | bebedouro 21 1 | lixeira 20 1');
        p.rep(3, 1.6, 0, 'vaso-sanitario 1.2 16 r2').put('biombo 2.2 15 r1 w2 t0 | biombo 3.8 15 r1 w2 t0 | chuveiro 7 16 r2 | chuveiro 7 15 r1 | chuveiro 7 14 r1 | pia 1 12 | pia 2 12 | pia 3 12 | lavatorio 7 12');
        p.rep(3, 1.6, 0, 'vaso-sanitario 9.2 16 r2').put('biombo 10.2 15 r1 w2 t1 | biombo 11.8 15 r1 w2 t1 | chuveiro 14 16 r2 | chuveiro 14 15 r1 | pia 13 12 | pia 14 12 | sangue 12 14');
        p.light('5 3.5 5 roxa .5 | 13 3.5 5 ciano .5 | 5 9.6 4 rosa .45 | 13 9.6 4 roxa .45 | 4.5 14.5 4 fria .7 | 12 14.5 4 fria .7 | 20 11.5 5 fria .5');
        return p;
      }], ['Ala B', () => {
        const p = plan(24, 18);
        p.room('hE', 0, 0, 24, 18).room('iE', 0, 10, 14, 8, 'Convivência').name('Cápsulas', 1, 1, 19, 9);
        p.door('automatica 6 10 w2 | elevador 21 8 | escada 17 13 down | janela 2 17 w4 | janela 8 17 w4 | janela 0 12 w4 | janela 6 0 w4 | janela 14 0 w4 | janela 23 13 w3');
        p.rep(9, 2, 0, 'capsula-dormir 1 1').rep(6, 2, 0, 'capsula-dormir 4 5').put('capsula-dormir 1 5 r3 | capsula-dormir 1 7 r3 | tapete 3 3 w14 h1.6 t1 | mala 9 4 t2 | mochila 14 8 | corpo 17 7 a70 t1 | sangue 16 8 | planta 19 5 | venda 22 1 t1 | bebedouro 21 1 | guarda-roupa 21 5 t1 | emergencia 20 7');
        p.put('sofa 1 11 w3 t1 | televisao 1 16 r2 | tapete 1 12.4 w4 h3 t2 | poltrona 4 14 r1 t1 | poltrona 1 13.4 r3 t1 | sinuca 7 13 | jukebox 12 11 | venda 11 11 t2 | mesa-redonda 11 14 t1 | cadeira 10.2 15.6 a30 t1 | cadeira 12 13 a340 t2 | planta 12 16 | lixeira 5 16 | terminal 9 11 | terminal 10 11 t1');
        p.put('caixa 22 16 | caixa 21 16 t1 | caixa-metal 22 15 | estante 15 16 w2 r2 t1');
        p.light('5 3.5 5 ciano .5 | 13 3.5 5 rosa .5 | 9 8 4 roxa .45 | 4 14 4.5 quente .65 | 10 14 4.5 quente .65 | 19 12 5 fria .45');
        return p;
      }]]
    },
    {
      id: 'shopping', name: 'Shopping', env: 'Cidade', use: 'Cerco, exploração', state: 'Em ruínas', dark: 0.7, words: 'centro comercial lojas cinema supermercado apocalipse',
      about: 'Lojas saqueadas em volta de uma praça tomada pelo mato. Em cima, o cinema e a praça de alimentação; a ala leste virou abrigo.',
      floors: [['Térreo', () => {
        const p = plan(60, 40);
        p.room('dE', 0, 0, 60, 40).room('hE', 17, 0, 10, 11, 'Roupas').room('eE', 26, 0, 10, 11, 'Eletrônicos').room('eE', 35, 0, 10, 11, 'Farmácia').room('dE', 17, 29, 10, 11, 'Lanchonete').room('eE', 35, 29, 10, 11, 'Implantes').name('Praça', 18, 11, 26, 5).name('Entrada', 27, 30, 8, 8);
        p.room('aE', 0, 0, 18, 9, 'Estoque').room('dE', 0, 8, 18, 24, 'Supermercado').room('eE', 0, 31, 18, 9, 'Câmara fria').room('eE', 44, 0, 16, 9, 'Enfermaria').room('hE', 44, 8, 16, 24, 'Abrigo').room('aE', 44, 31, 16, 9, 'Geradores');
        p.fill('G', 18, 10, 8, 1).fill('G', 27, 10, 8, 1).fill('G', 36, 10, 8, 1).fill('G', 18, 29, 8, 1).fill('G', 36, 29, 8, 1).fill('G', 17, 11, 1, 18).fill('G', 28, 39, 6, 1);
        p.patch('n', 31, 20, 8, 5.4, 2, 'd').patch('l', 37, 22, 3, 2, 1, 'n').patch('t', 21, 26, 3.4, 2, 3, 'dG').patch('t', 41, 13, 2.4, 2, 1, 'dG').patch('t', 28, 37, 2, 3, 4, 'dG').patch('t', 6, 26, 3, 2, 2, 'd').patch('t', 33, 7, 1.6, 2.4, 2, 'e').patch('t', 12, 5, 2.6, 1.8, 1, 'a');
        p.door('automatica 21 10 w2 broken | automatica 30 10 w2 open | automatica 39 10 w2 broken | automatica 21 29 w2 open | automatica 39 29 w2 broken | automatica 17 13 w2 broken | automatica 17 24 w2 open | automatica 31 39 w2 broken | porta 8 8 broken | porta 8 31 locked | garagem 3 0 w4 | porta 51 8 | porta 51 31 | garagem 53 39 w4 locked | porta 44 19 w2 | janela 59 12 w4 | janela 59 22 w4 | escada 20 13 up | escada 41 24 up');
        p.put('fonte 28.5 17.5 w5 h5 | arvore 25 13 w3 h3 t1 | arvore 36 21 w4 h4 | arvore-seca 24 21 | arbusto 34 15 | arbusto 27 22 t1 | arbusto 35 26 | cipo 38 11.4 w3 h2 | canteiro 22 17 r1 w4 | canteiro 26 26 w4 | pilar 24 12 | pilar 38 12 | pilar 24 27 t3 | pilar 38 27 | pilar-caido 19 24 a20 w4 | pedregulho 18 27 | pedra 23 25 | pedregulho 42 11 w2 h2 | pedra 40 14 | banco 31 14 | banco 31 25 r2 | lixeira 29 13 | corpo 33 13 a60 t1 | sangue 34 13 | ossada 20 20 a30 | tela 29 11 w4 x | cogumelos 35 19 | terminal 26 11 x');
        p.put('carro 29 33 a14 t3 | sucata 28 31 | tapete 31 35 w3 h2 t0 | pedra 30 38 | planta 27 30 | barricada 27 29 w3 | barricada 32 29 w3 a350');
        p.put('guarda-roupa 18 1 | guarda-roupa 20 1 t1 | guarda-roupa 24 2 r1 | guarda-roupa 24 5 r1 t1 | tapete 20 3.6 w3 h4 t2 | poltrona 18 5 r3 t4 | balcao 19 8 w3 t1 | mala 22 3 | mala 23 4.4 t1 | mochila 22 7 | guarda-roupa 18 3 r3 a75 | biombo 23 7 r1 w2 t1');
        p.put('tela 27 1 w3 | tela 31 1 w3 x | gondola 28 3.4 w4 | gondola 28 5.6 w4 a8 | televisao 27 8 r3 x | drone-desligado 33 3 | cabos 32 8.4 | caixa-metal 34 1 t1 | pedra 33 6 | pilar-caido 31 7.4 a40');
        p.put('remedios 36 1 | remedios 37 1 | estante 38 1 w4 t1 | geladeira 43 1 | gondola 37 3.6 w5 | gondola 37 5.6 w3 a350 | balcao 41 7 r1 w3 | reagentes 42 5 a30 | soro 36 8 | sangue 38 7 | corpo 37 7.4 a290 t2 | lixeira 36 5');
        p.put('pilha-caixas 1 1 | pilha-caixas 1 3 | caixa 1 5 t1 | caixa 2 5 | caixa 3 6 | estante 9 1 w5 t1 | estante 9 3 w5 t1 a4 | empilhadeira 7 4 a30 | barril 16 1 | barril 16 2 t2 | caixa-metal 15 1 | pedregulho 11 5 | pedra 14 6 | corpo 5 4 a120 | sangue 5 5 | caixa 14 4 t1');
        p.rep(6, 1, 0, 'geladeira 2 9').rep(3, 0, 3, 'gondola 2 12 w8').put('gondola 3 21 w7 a354 | gondola 2 24 w5 | gondola 8 25 w5 a30 | pedregulho 4 26 | pedra 7 27 | gondola 2 28.6 w6 r2 | banca 11 9 t2').rep(3, 0, 5, 'balcao 13 12 r1 w3 t2 | cadeira 12 13 r3 t3').put('caixa 11 17 t1 | caixa 10 20 | sangue 9 23 | corpo 9 22 a200 t1 | mochila 11 22 | lixeira 16 12 | venda 16 9 | venda 15 9 t1 | hidrante 16 30 | sucata 13 28 | arbusto 15 26 t1');
        p.put('gavetas-frias 1 32 w5 | gavetas-frias 10 32 w5 | mesa 3 35 w3 t3 | casulo 1 36 a20 | casulo 13 35 | casulo 15 36 a340 | gosma 11 35 w3 h2.4 | gosma 5 37 t1 w1.6 h1.4 | teia 15 32 | teia 1 34 w1.6 h1.6 | ossada 7 36 a50 | sangue 9 34 | corpo 8 37 a80 | emergencia 7 32');
        p.put('balcao 18 36 w5 t1 | fogao 18 38 r2 | fogao 19 38 r2 | pia 20 38 r2 | geladeira 22 38 r2 | geladeira 25 38 r2 | mesa-redonda 19 31 t1 | cadeira 18 31.5 r3 t1 | cadeira 21 31.4 a70 t1 | mesa-redonda 23 32.4 | cadeira 24 34.4 a200 t1 | neon 23 30 t5 x | banqueta 19 35 | banqueta 21 35 | jukebox 25 30 x | sangue 22 34');
        p.put('cadeira-implante 37 35 | cadeira-implante 41 35 | braco-robotico 39 35.4 | balcao 37 32 w4 t2 | cadeira 38 31 t3 | gavetas-frias 38 38 r2 w4 | monitor 36 34 x | estacao-medica 36 30 r3 | arma 40 33 a20 | corpo 41 33 a100 t1 | lixeira 43 30 | mochila 42 38');
        p.put('sacos-areia 41.4 17 r1 w3 | sacos-areia 41.4 21 r1 w3 | barril-chamas 43 16 | barricada 42 15 | tenda 46 10 t1 | tenda 50 10 | tenda 54 10 t2 | beliche 57 17 | beliche 57 19.4 r2 t1 | beliche 55 17 t2 | fogueira 50 19 | tronco 49 17 | banco 49 21.4 r2 | cadeira 53 19 r1 t4 | mesa 46 25 w4 t0 | cadeira 47 24 | cadeira 48 26 r2 | fogao 45 28 r3 | caixa-dagua 45 29 t1 | caixa 50 29 | caixa 51 29 t1 | pilha-caixas 52 28 | bau 55 30 r2 | suporte-armas 56 30 r2 | tapete 48 17 w6 h5 t2 | planta 58 9 | lanterna 48 25 | mochila 55 14.6 | televisao 57 25 r1 | sofa 54.6 24 r3 w3 t2 | caixa-metal 45 16 | caixa-metal 45 22 t1');
        p.put('maca 45 1 | cama-hospitalar 47 1 | cama-hospitalar 49 1 t1 | soro 46 1 | monitor 48 1 | remedios 57 1 | remedios 58 1 | pia 58 3 r1 | mesa-cirurgica 54 3 | lavatorio 55 1 | biombo 52 1 r1 w4 t1 | mesa-computador 46 5 r2 | cadeira 46.6 4 | planta 58 7 | caixa 45 7 t1 | sangue 54 5.4');
        p.put('gerador 46 33 | gerador 46 36 t2 x | combustivel 49 36 | barril 48 32 t2 | barril 49 32 t2 | painel-eletrico 45 32 | cabos 48 34 w3 | moto 56 34 t1 | moto 58 34 a10 | pneus 58 32 | sucata 51 33 | caixa-metal 45 38 t1 | estante 55 32 w2 t1');
        p.light('31 20 7 fria .5 | 23 12.6 4 fria .35 | 40 26 4 fria .35 | 21.5 5 4 quente .35 | 30 5 4 ciano .35 | 40 5 4 verde .4 | 8 13 5 fria .35 | 9 27 5 fria .3 | 9 35 5 verde .5 | 22 33 4 rosa .4 | 40 34 4 ciano .45 | 51 13 5 quente .5 | 47 27 4 quente .55 | 56 19 4 quente .45 | 50 4 5 fria .65 | 50 35 5 quente .5 | 31 36 4 fria .5');
        return p.entry('32 38 Entrada | 4 1 Doca');
      }], ['Primeiro andar', () => {
        const p = plan(60, 40);
        p.room('dE', 0, 0, 60, 40).room('hE', 0, 0, 18, 25, 'Cinema').room('hE', 0, 24, 18, 16, 'Bilheteria do cinema').room('eE', 17, 0, 10, 6).room('eE', 26, 0, 10, 6).room('eE', 35, 0, 12, 6).room('hE', 46, 0, 14, 12, 'Administração').room('fE', 46, 11, 14, 9, 'Segurança').room('aE', 46, 19, 14, 21, 'Ala desabada').room('hE', 17, 29, 11, 11, 'Livraria').room('fE', 27, 29, 11, 11, 'Academia').room('hE', 37, 29, 10, 11, 'Brinquedos').name('Praça de alimentação', 18, 6, 28, 7);
        p.room('.H', 23, 15, 17, 12).fill('d', 18, 5, 8, 1).fill('d', 27, 5, 8, 1).fill('d', 36, 5, 10, 1).fill('G', 18, 29, 9, 1).fill('G', 28, 29, 9, 1).fill('G', 38, 29, 8, 1);
        p.patch('t', 53, 30, 6.6, 9, 2, 'aE').patch('.', 53, 30.4, 4.6, 6.6, 2, 'aEt').patch('t', 44, 24, 2.6, 4, 1, 'dE').patch('n', 21, 9, 2.4, 1.6, 1, 'd').patch('t', 40, 14, 3, 2, 4, 'dH').patch('.', 40, 15.6, 1.2, 1, 4, 'tH');
        p.door('automatica 17 26 w2 open | porta 4 24 w2 | porta 12 24 w2 broken | porta 46 8 | porta 46 15 broken | automatica 21 29 w2 open | automatica 31 29 w2 broken | automatica 41 29 w2 open | porta 55 11 | escada 20 13 down | escada 41 24 down | janela 0 28 w4 | janela 0 34 w4 | janela 20 39 w4 | janela 30 39 w4 broken | janela 50 0 w5 | janela 59 3 w4');
        p.put('tela 2 1 w14').rep(4, 0, 3.4, 'arquibancada 2 7 w6 r2 | arquibancada 10 7 w6 r2').put('corpo 5 4 a100 t1 | sangue 6 4 | casulo 15 3 a20 | teia 1 1 | teia 14.6 21.6 | gosma 1 20.6 w2 h2 | mochila 9 13 | lixeira 8 22 | ossada 8 18 r1 | cabos 6 4.8');
        p.put('balcao 1 30 r3 w5 t1 | bebidas 1 26 r3 w3 | venda 3 38 r2 | venda 4 38 r2 t1 | jukebox 5 38 r2 | sofa 9 36 w3 r2 t1 | sofa 13 36 w3 r2 t1 | tapete 6 28 w8 h6 t0 | poltrona 7 29 r3 t1 | poltrona 12 32 r1 t1 | planta 16 25 | planta 1 25 | planta 16 38 | neon 9 25 t4 | catraca 4 26 | catraca 6 26 | catraca 11 26 | catraca 14 26 | lixeira 15 38 | terminal 1 37 r3 | mesa 9 30 w3 t1 | mala 11 34 a30');
        p.put('fogao 18 1 | fogao 19 1 | pia 20 1 | geladeira 25 1 | balcao 18 4 w7 t1 | neon 21 1 t5 | fogao 27 1 | pia 28 1 | geladeira 33 1 | geladeira 34 1 | balcao 27 4 w7 t2 | sangue 30 2 | fogao 36 1 | fogao 37 1 | pia 38 1 | geladeira 45 1 | balcao 36 4 w8 | barril 44 1 t1 | tela 40 1 w3 x');
        p.rep(5, 5.4, 0, 'mesa-redonda 20 8 t1 | cadeira 19 8.5 r3 t1 | cadeira 22 8.5 r1 t1').put('mesa-redonda 24 11.4 t2 | cadeira 26 12 a100 t2 | mesa-redonda 31 11.4 t2 | cadeira 30 12 r3 t2 | cadeira 33 11 a60 t2 | mesa-virada 36 12 | cadeira 38 11 a130 | arbusto 20 10 | cogumelos 22 10 | corpo 28 10 a20 t2 | sangue 29 11 | planta 45 6 | lixeira 18 7 | lixeira 34 12 | mochila 27 12.6');
        p.put('banco 19 18 r3 | banco 19 22 r3 | planta 18 17 | planta 18 25 | pilar 22 14 | pilar 40 27 | pilar 22 27 | canteiro 26 27 w4 | canteiro 33 27 w4 | pedregulho 43 21 | pedra 42 19 | pedra 44 25 | pilar-caido 41 12 a60 | cipo 24 27.2 w2 h1.6 | barricada 43 17 a20 | ossada 20 26.6');
        p.rep(3, 0, 2.4, 'estante 18 31.4 w4').rep(3, 0, 2.4, 'estante 23 31.4 w3').put('estante 18 38 r2 w5 | balcao 24 37 w3 t0 | poltrona 26 30 t2 | planta 18 30');
        p.put('esteira 28 31 r1 w3 | esteira 30 31.6 r1 w3 | esteira 33 31 r1 w3 | banco 35 35 | pneus 28 37 | tela 28 38 r2 w4 x | bebedouro 36 30 | mochila 34 37 | tapete 30 35.4 w4 h2 t1 | sangue 34 33 | corpo 33 35 a30 t2');
        p.put('estante 38 38 r2 w4 | estante 45 31 r1 w4 | gondola 39 31.4 w4 | gondola 39 34 w4 a6 | tapete 42 35.6 w3 h2 t3 | balcao 43 38 r2 w2 | bau 38 36 | mala 41 36 t1 | drone-desligado 44 36');
        p.put('mesa 50 3 w4 h2 t1 | cadeira 51.5 1.8 t0 | poltrona 50 6 r2 t0 | poltrona 53 6 r2 t0 | cofre 58 1 | estante 47 1 w3 | arquivo 57 1 | planta 58 10 | planta 47 10 | sofa 56 5 r1 w3 t0 | tapete 49 2.4 w6 h5 t0 | mesa-computador 49 9 r2 t1 | cadeira 49.6 8 | arquivo 52 10 r2 | arquivo 53 10 r2 | cronos 57 2 | caixa 56 10');
        p.put('console 48 12 w5 | tela 54 12 w3 | cadeira 49 13 r2 t3 | cadeira 51 13.2 a200 t3 | suporte-armas 47 18 w3 r2 | rack 58 12 | rack 58 13 | mesa 52 16 w3 t3 | arma 53 15 a30 | cofre 58 18 r2 | sangue 55 15 | corpo 56 15 a120');
        p.put('pedregulho 47 20 | pedregulho 57 20 w2 h2 | pedra 50 21 | pedra 56 23 | pilar-caido 48 38 | pedregulho 57 37 w2 h2 | tubulacao 47 23 r1 w4 | cabos 52 21 | caixa 48 36 | arbusto 47 37 t1 | cipo 55 38 | teia 57 24');
        p.light('9 4 6 fria .5 | 9 15 6 roxa .35 | 9 30 6 rosa .5 | 21 4 4 rosa .45 | 30 4 4 fria .5 | 41 4 4 quente .4 | 24 9 5 fria .4 | 36 9 5 fria .4 | 20 19 4 fria .35 | 42 21 4 fria .3 | 31 28 5 fria .4 | 22 34 4 quente .4 | 32 34 4 ciano .4 | 42 34 4 rosa .4 | 52 5 5 quente .5 | 51 14 5 ciano .5 | 53 30 7 fria .4');
        return p;
      }]]
    },
    {
      id: 'metro', name: 'Metrô', env: 'Cidade', use: 'Perseguição, combate', dark: 0.3, words: 'trem subterrâneo plataforma transporte trilhos',
      about: 'Saguão com catracas e bilheteria em cima. Embaixo, a plataforma no meio com um trem de cada lado e os túneis abertos.',
      floors: [['Saguão', () => {
        const p = plan(60, 24);
        p.room('dA', 0, 0, 60, 24).room('hA', 6, 0, 12, 7, 'Bilheteria').room('fA', 22, 0, 16, 7, 'Funcionários').room('fA', 42, 0, 12, 7, 'Segurança').room('eA', 0, 17, 9, 7, 'Banheiro').room('eA', 8, 17, 9, 7, 'Banheiro').room('aA', 43, 17, 17, 7, 'Depósito').name('Área paga', 21, 8, 18, 2);
        p.fill('G', 8, 6, 8, 1).fill('H', 19, 7, 1, 3).fill('H', 19, 14, 1, 3).fill('H', 40, 7, 1, 3).fill('H', 40, 14, 1, 3).fill('H', 19, 17, 22, 1).fill('H', 19, 7, 3, 1).fill('H', 38, 7, 3, 1);
        p.door('automatica 0 10 w3 | automatica 59 10 w3 | porta 17 3 | porta 25 6 locked | porta 48 6 | porta 4 17 | porta 12 17 | porta 47 17 locked | garagem 52 23 w4 | automatica 28 23 w4 | escada 23 10 down | escada 35 10 down | elevador 29 11 | janela 2 0 w3 | janela 55 0 w3 | janela 20 23 w5 | janela 35 23 w5');
        p.rep(4, 0, 1, 'catraca 19 10 r1 | catraca 40 10 r1').rep(3, 2.4, 0, 'balcao 8.4 4 w2 t2 | cadeira 9 3 t3').put('arquivo 7 1 | cofre 8 1 | rack 16 1 | planta 7 5 | tela 9 7.2 w6 t1');
        p.put('mesa 25 3 w4 t3 | cadeira 26 2 t3 | cadeira 27 4 r2 t3 | geladeira 23 1 | fogao 24 1 | sofa 31 1 w3 t3 | televisao 31 5 r2 | guarda-roupa 35 1 t1 | guarda-roupa 36 3 r1 t1 | venda 23 5 r2 | banco 28 1 w2');
        p.put('console 43 1 w5 | tela 49 1 w3 | cadeira 44 2 r2 t3 | cadeira 46 2 r2 t3 | suporte-armas 43 5 w3 r2 | cofre 52 5 r2 | mesa-computador 49.6 3 t2 | cadeira 50.2 4 r2 t3 | arquivo 52 1');
        p.rep(3, 2, 0, 'vaso-sanitario 1 22 r2').rep(2, 2, 0, 'biombo 2 21 r1 w2 t0').put('pia 1 18 | pia 2 18 | lavatorio 7 18').rep(3, 2, 0, 'vaso-sanitario 9 22 r2').rep(2, 2, 0, 'biombo 10 21 r1 w2 t1').put('pia 14 18 | pia 15 18 | lavatorio 9 18');
        p.put('caixa 44 18 | pilha-caixas 44 20 | caixa-metal 58 18 | caixa-metal 58 19 t1 | estante 49 18 w5 t1 | empilhadeira 48 20 a20 | barril 58 22 t1 | barril 57 22 | lixeira 46 22 | pneus 55 18');
        p.put('banca 3 8 t1 | barraca-comida 2 14 t1 | banqueta 4 14 | banqueta 4 15 | venda 18 18 | venda 17 18 t1 | terminal 18 8 r3 | terminal 18 15 r3 | terminal 41 8 r1 | terminal 41 15 r1 | banco 10 13 | banco 13 13 | banco 45 13 | banco 48 13 | planta 9 13 | planta 15 13 | planta 44 13 | planta 50 13 | lixeira 12 13 | lixeira 47 13 | jukebox 57 8 | banca 52 14 t3 | bebidas 53 8 w3 | neon 55 7.2 t1 | camera 20 8 | camera 39 8 | holoprojetor 29 8 t0 | tapete 27 19 w6 h3 t1 | planta 20 18 | planta 40 18 | sofa 22 18 w3 t3 | sofa 35 18 w3 t3 | faixa-perigo 23 13.2 w2 | faixa-perigo 35 13.2 w2 | cone 33 14 | bueiro 30 15');
        p.light('5 11 6 fria .7 | 13 11 5 fria .6 | 24 11 5 fria .6 | 36 11 5 fria .6 | 30 9 5 ciano .5 | 47 11 5 fria .6 | 55 11 6 fria .7 | 30 20 6 quente .6 | 12 3 4 quente .6 | 30 3 5 quente .55 | 48 3 5 ciano .55 | 4 20 4 fria .6 | 12 20 4 fria .6 | 51 20 5 quente .5');
        return p.entry('1 11 Rua oeste | 58 11 Rua leste | 30 22 Praça');
      }, 0], ['Plataforma', () => {
        const p = plan(60, 24);
        p.room('bA', 0, 0, 60, 24).fill('c', 10, 7, 40, 10).room('fA', 0, 7, 11, 10, 'Sala técnica').room('gA', 49, 7, 11, 10, 'Ventilação').name('Plataforma', 14, 10, 7, 3).fill('b', 0, 2, 1, 4).fill('b', 59, 2, 1, 4).fill('b', 0, 18, 1, 4).fill('b', 59, 18, 1, 4);
        p.door('porta 10 11 w2 | porta 49 11 w2 locked | escada 23 10 up | escada 35 10 up | elevador 29 11');
        p.put('trilhos 0 2.5 w60 h3 | trilhos 0 18.5 w60 h3 | faixa-perigo 11 7 w38 | faixa-perigo 11 16 w38 | vagao 12 2.5 t0 | vagao 21.2 2.5 t0 | vagao 30.4 2.5 t0 | vagao 32 18.5 t1 | vagao 41.2 18.5 t1');
        p.rep(5, 7, 0, 'pilar 15 8 | pilar 15 15').rep(4, 7, 0, 'tela 17 8 w3 t1 | banco 17 14.6 | banco 19 14.6').rep(3, 14, 0, 'lixeira 14 14.6').put('venda 12 8 | venda 13 8 t1 | hidrante 47 8 | camera 21 8 | camera 35 8 | cone 46 14 | caixa-metal 47 14 | mala 26 13 | mochila 33 9 | planta 28 9 | planta 32 9 | planta 28 13 | planta 32 13 | bebedouro 48 9 r1');
        p.put('rack 1 8 w5 | painel-eletrico 7 8 | painel-eletrico 8 8 | console 1 15 w4 r2 | cadeira 2 14 t3 | gerador 7 13 | cabos 3 10 w3 | caixa-metal 6 15 t1 | terminal 1 11 r3');
        p.put('exaustor 51 8 w3 h3 | exaustor 55 8 w3 h3 | tubulacao 51 12 w6 | valvula 57 12 | gerador 56 14 t2 | caixa 51 15 | caixa 52 15 t1 | barril 53 15 t2');
        p.put('pedra 11 1 | sucata 54 20.6 a20 | caixa-metal 4 21.4 | cabos 7 21.6 w3 | tubulacao 1 1 w8 | tubulacao 44 22 w8 | emergencia 1 6 | emergencia 58 6 | emergencia 1 17 | emergencia 58 17');
        p.light('16 12 6 fria .65 | 24 8.6 4 fria .5 | 30 12 6 fria .65 | 36 8.6 4 fria .5 | 44 12 6 fria .65 | 16.5 4 5 quente .6 | 25.7 4 5 quente .6 | 35 4 5 quente .6 | 36.5 20 5 quente .6 | 45.7 20 5 quente .6 | 5 11 4 ciano .55 | 54 12 4 fria .4 | 20 20 5 fria .35');
        return p.entry('1 4 Túnel oeste | 58 20 Túnel leste');
      }, -1]]
    },
    {
      id: 'estacao-espacial', name: 'Estação espacial', env: 'Espaço', use: 'Exploração, terror', dark: 0.4, back: 'stars', words: 'espaço órbita anel nave orbital sideral',
      about: 'Um anel em volta do centro de comando, ligado por quatro braços. Laboratórios, hangar, jardim, alojamento e eclusas.',
      floors: [['Anel', () => {
        const p = plan(60, 60);
        const paint = (ch, x, y, w, h) => p.each(x, y, w, h, (a, b) => { if (p.at(a, b) === 'f') p.fill(ch, a, b, 1, 1); }); // troca só o piso do anel
        p.octagon('fB', 30, 30, 29.5, 41.5).octagon('B', 30, 30, 21.5, 30).octagon('.', 30, 30, 20.5, 28.6);
        [18, 41].forEach((n) => p.fill('B', n, 1, 1, 10).fill('B', n, 49, 1, 10).fill('B', 1, n, 10, 1).fill('B', 49, n, 10, 1));
        paint('e', 19, 1, 22, 10); paint('n', 19, 49, 22, 10); paint('h', 1, 19, 10, 22); paint('a', 49, 19, 10, 22); paint('e', 1, 1, 17, 17); paint('g', 1, 42, 17, 17);
        p.room('fB', 27, 8, 6, 14).room('fB', 27, 38, 6, 14).room('fB', 8, 27, 14, 6).room('fB', 38, 27, 14, 6).octagon('eB', 30, 30, 10, 14.4, 'Comando').fill('K', 59, 29, 1, 11).patch('l', 24, 55, 3, 1.8, 2, 'n').patch('o', 35, 55, 3, 1.6, 1, 'n');
        p.name('Laboratórios', 19, 2, 22, 4).name('Hangar', 51, 20, 7, 5).name('Jardim', 19, 52, 22, 3).name('Alojamento', 1, 20, 7, 20).name('Enfermaria', 6, 8, 9, 8).name('Armazém', 45, 8, 9, 8).name('Eclusas', 45, 45, 9, 8).name('Máquinas', 6, 45, 9, 8);
        p.door('automatica 28 8 w4 | automatica 28 51 w4 | automatica 8 28 w4 | automatica 51 28 w4 | blindada 29 20 w2 | blindada 29 39 w2 | blindada 20 29 w2 | blindada 39 29 w2');
        p.door('automatica 18 4 w2 | automatica 41 4 w2 | automatica 18 54 w2 | automatica 41 54 w2 | automatica 4 18 w2 | automatica 4 41 w2 | automatica 54 18 w2 | blindada 54 41 w2 | janela 21 0 w7 | janela 32 0 w7 | janela 21 59 w7 | janela 32 59 w7 | janela 0 21 w7 | janela 0 32 w7');
        p.put('holoprojetor 28 28 w4 h4 t0 | console 27 23 w6 | console 27 36 w6 r2 | console 23 27 r3 w6 t1 | console 36 27 r1 w6 t1 | tela 27 21 w6 | tela 27 38 w6 r2 | rack 25 22 | rack 34 22 | rack 25 37 r2 | rack 34 37 r2').rep(2, 3, 0, 'cadeira 28 24 r2 t3 | cadeira 28 35 t3').rep(2, 0, 3, 'cadeira 24 28 r1 t3 | cadeira 35 28 r3 t3').put('poltrona 29.5 25.6 t3 | terminal 21 26 r3 | terminal 38 26 r1 | terminal 21 33 r3 | terminal 38 33 r1');
        p.rep(3, 7, 0, 'bancada 20 4 w5 | cadeira 21 5 r2 t3 | cadeira 23 5 r2 t3').put('reagentes 19 1 w4 | centrifuga 23 1 | microscopio 24 1 | amostras 26 1 | contencao 28 1 w4 h2 | tanque 33 1 w2 h2 t0 | tanque 36 1 w2 h2 t2 | criogenica 39 1 | criogenica 40 1 | lavatorio 19 7 r3 | planta 26 7 | planta 33 7 | console 34 7 r2 w3 | drone-desligado 22 7');
        p.rep(3, 3, 0, 'canteiro 20 52.4 w2').rep(3, 3, 0, 'canteiro 32.6 52.4 w2').put('arvore 20 56 w3 h3 | arvore 37 55 w3 h3 t1 | arbusto 26 57 t1 | arbusto 31 57 | cogumelos 24 54 | banco 28 54 | banco 30 54 | tronco 32 57.6 | caixa-dagua 19 51 w1.4 h1.4 | lavatorio 40 50 r1 | arbusto 34 53.8 | pedra 33 55 | pedra 37 54');
        p.rep(4, 0, 2.2, 'beliche 1 20 r3 t0').put('capsula-dormir 1 32 r3 | capsula-dormir 1 34 r3 | capsula-dormir 1 36 r3 | capsula-dormir 1 38 r3 | guarda-roupa 6 19 | guarda-roupa 2 19 t1 | mesa-redonda 4 24 t2 | cadeira 3 24.5 r3 t0 | cadeira 6 24.5 r1 t0 | sofa 4 31 t0 w3 | tapete 4 32 w4 h3 t1 | mesa 5 33 w2 t2 | televisao 5 35.4 r2 | geladeira 7 37 r1 | fogao 7 38 r1 | pia 7 39 r1 | jukebox 8 40 r2 | planta 7 21 | bebedouro 3 40 r2 | chuveiro 9 19 | biombo 8 19 r1 w2 t0');
        p.put('pouso 52 32.5 w7 h7 t1 | aeronave 52.4 33.5 r3 t1 | faixa-perigo 58 29 r1 w11 | combustivel 56 21 t2 | empilhadeira 53 21 a20 | caixa-metal 57 24 | caixa-metal 57 25 t1 | caixa-metal 56 25 t3 | pilha-caixas 54 24 | bancada 56 19 w2 | caixa 53 26 t1 | suporte-armas 52 19 w2 | cabos 55 27 w3 | holofote 52 26 r3 | holofote 52 32 r3 | botijao 58 19 | botijao 58 20 t1 | console 56 40 r2 w2 | drone-desligado 56 29');
        p.put('cama-hospitalar 15.5 5.1 a315 | cama-hospitalar 12.7 7.9 a315 t1 | cama-hospitalar 9.9 10.7 a315 | cama-hospitalar 7.1 13.5 a315 t1 | monitor 14.1 6.7 a315 | soro 11.3 9.5 | monitor 8.5 12.3 a315 | soro 5.8 15 | remedios 17 9 r1 | remedios 17 8 r1 | lavatorio 17 10 r1 | mesa-cirurgica 11.6 13.4 a45 | tomografo 13.8 9.8 a45 | pia 9 17 r2 | reagentes 7 17 r2 w2');
        p.put('pilha-caixas 43 5 | pilha-caixas 47 9 a45 | caixa-metal 43 8 t1 | caixa-metal 43 9 | conteiner 49.2 11.8 a315 w2 h4 t1 | caixa 44 9 | caixa 45 10 t1 | caixa 46 11 | barril 47 13 | barril 48 14.2 t2 | estante 42 8 r3 w2 t1 | empilhadeira 45 7 a315 | combustivel 52 16 t1 | caixa 50 16 t1');
        p.put('gerador 14 51 a315 | gerador 11.4 48.4 a315 t2 | nucleo 9.4 45.4 w3 h3 | tubulacao 8 42 w4 t1 | valvula 12 44 | painel-eletrico 15 46.4 a45 | painel-eletrico 16.2 47.6 a45 | console 6 42 w2 | cadeira 6.5 43 r2 t3 | exaustor 12.6 45.8 a315 w1.6 h1.6 | cabos 13 48.6 a40 w2 | barril-toxico 10 49 | barril-toxico 6 44 | botijao 16 51 | caixa-metal 17 50 t3');
        p.door('escotilha 46 47 | escotilha 47 46').put('capsula-dormir 44.4 50.5 a135 | capsula-dormir 47.7 47.2 a135 | capsula-dormir 51 43.9 a135 | faixa-perigo 44.4 48.8 a315 w2 | faixa-perigo 48.4 44.8 a315 w2 | guarda-roupa 42 49 r3 t1 | guarda-roupa 49 42 t1 | terminal 45 46 a315 | emergencia 43 53 | emergencia 53 43 | mochila 46 51.4 | botijao 42 53 | botijao 42 52 t1 | corpo 50 45.6 a60 t2 | mala 43 51');
        p.put('planta 28 10 | planta 31 10 | planta 28 49 | planta 31 49 | lampada 28 15 | lampada 31 44 | caixa-metal 12 28 | caixa 47 31 | terminal 31 14 r1 | hidrante 28 44 r3');
        p.light('30 30 9 ciano .6 | 30 4 7 fria .75 | 22 4 5 fria .6 | 38 4 5 ciano .55 | 24 55 6 rosa .5 | 36 55 6 rosa .5 | 30 55 5 quente .5 | 4 23 5 quente .6 | 5 34 6 quente .6 | 55 30 8 fria .7 | 54 21 4 quente .5 | 54 38 4 quente .5 | 12 11 6 fria .75 | 47 9 6 quente .5 | 10 48 6 ciano .55 | 49 49 6 vermelha .45 | 30 14 4 fria .45 | 30 45 4 fria .45 | 14 30 4 fria .45 | 45 30 4 fria .45');
        return p.entry('57 30 Hangar | 45 53 Eclusa');
      }]]
    },
    {
      id: 'templo', name: 'Templo', env: 'Subterrâneo', use: 'Chefe, terror', dark: 0.72, words: 'culto igreja ritual altar éter religião seita catedral',
      about: 'Salão de oito lados com os bancos virados para o altar, onde o Éter escorre pelo chão. Atrás dele, a escada para a cripta.',
      floors: [['Salão', () => {
        const p = plan(30, 30);
        p.room('jD', 0, 0, 30, 30).octagon('jD', 15, 15, 15, 20.4, 'Salão').fill('j', 4, 4, 2, 2).fill('j', 24, 4, 2, 2).fill('j', 4, 24, 2, 2).fill('j', 24, 24, 2, 2);
        p.patch('s', 15, 8, 3.6, 2.4, 2, 'j').trail('s', [13, 9, 9, 12, 8, 17, 4, 20], 1.1, 1, 'j').trail('s', [17, 9, 21, 12, 22, 17, 26, 20], 1.1, 2, 'j').trail('s', [12, 7, 6, 8, 3, 11], 1, 3, 'j').trail('s', [18, 7, 24, 8, 27, 11], 1, 1, 'j');
        p.door('porta 14 29 w2 | escada 10 1 down | escada 18 1 down | janela 0 13 w4 | janela 29 13 w4 | janela 9 29 w3 | janela 18 29 w3');
        p.put('altar 13 6 w4 h2 t0 | cristal-eter 11 8 | cristal-eter 18 8 | cristal-eter 14.4 3 w1.4 h1.4 | estatua 8 4 t2 | estatua 20 4 t2 | braseiro 11 5 | braseiro 18 5 | bandeira 12.4 1 w2 t0 | bandeira 15.8 1 w2 t0 | tapete 14 10 w2 h18 t3');
        p.rep(5, 0, 2.4, 'banco 9.6 14 r2 | banco 11.6 14 r2 | banco 16.4 14 r2 | banco 18.4 14 r2').put('pilar 6 9 t2 | pilar 23 9 t2 | pilar 4 15 t2 | pilar 25 15 t2 | pilar 6 21 t2 | pilar 23 21 t2 | pilar 10 26 t2 | pilar 19 26 t2 | braseiro 13 27 | braseiro 16 27 | tocha 1 11 r3 | tocha 1 19 r3 | tocha 28 11 r1 | tocha 28 19 r1 | corpo 15.2 11.2 a20 t0 | sangue 14.4 12');
        p.put('guarda-roupa 1 1 t0 | bau 1 3 r3 | mesa 3 1 w3 t1 | tocha 1 5 r3 | cofre 28 1 | cronos 27 2 | bau 26 1 | bau 28 3 r1 | estante 22 1 w3 | tocha 28 5 r1 | cama 1 26 w2 h2 r2 t0 | mochila 3 28 | mesa-redonda 1 23 w1.6 h1.6 | bau 5 28 r2 | jaula 27 27 | jaula 24 27 | ossada 26 25.6 r1 | sangue 25 26 | tocha 28 24 r1');
        p.light('15 8 7 roxa .65 | 6 11 4 roxa .35 | 23 11 4 roxa .35 | 15 20 5 quente .35');
        return p.entry('15 28 Porta principal');
      }], ['Cripta', () => {
        const p = plan(30, 30, 'D');
        p.room('jD', 7, 0, 16, 7, 'Antecâmara').room('kD', 0, 6, 8, 18, 'Ossário').room('jD', 22, 6, 8, 18, 'Sepulcros').room('jD', 9, 24, 12, 6, 'Relicário').octagon('kD', 15, 15.5, 7.5, 11, 'Portal').fill('j', 14, 7, 2, 2).fill('j', 14, 22, 2, 2);
        p.patch('s', 15, 15.5, 4.4, 4.2, 2, 'k').patch('t', 3, 20, 2.4, 2, 1, 'k').patch('k', 26, 21, 2, 1.6, 2, 'j').patch('o', 4, 9, 2, 1.4, 3, 'k');
        p.door('escada 10 1 up | escada 18 1 up | porta 14 6 w2 | porta 7 15 | cela 22 15 | secreta 14 24 w2 locked');
        p.put('portal 13 13.5 w4 h4 t0 | braseiro 10 12 | braseiro 19 12 | braseiro 10 18 | braseiro 19 18 | cristal-eter 14.5 20 t0 | cristal-eter 9 13 t2 | cristal-eter 20 17 t2 | corpo 12 19.4 a40 t0 | sangue 13 20 | mochila 17 20');
        p.rep(5, 0, 3, 'tumba 23 7.4 r1 t1 | tumba 27 7.4 r3 t1').put('tumba-aberta 25 21 t1 | tocha 25 7 | tocha 26 7').put('ossada 4.6 8 a130 | ossada 1 14.4 a20 | ossada 4.6 14.6 a60 | ossada 2 16.6 a300 | ossada 4.6 18.8 a100 | gosma 2 20 w3 h2 t1 | casulo 1 18 | casulo 6 21 a20 | teia 5.4 7 w1.6 h1.6 | teia 1 21.4 w1.6 h1.6 | tumba-aberta 3 12 t0 | pedregulho 4 16 w1.6 h1.6 | cogumelos 2 10 | lanterna 6 13');
        p.put('estatua 12 1 t2 | estatua 16 1 t2 | tocha 8 1 | tocha 21 1 | bau 8 5 r2 | caixa 21 5 | altar 13 26 w4 h1.6 t3 | bau 10 28 r2 | bau 11 28 r2 | cofre 19 28 r2 | cronos 18 27 | cristal-eter 10 25 t1 | cristal-eter 19 25 t1 | suporte-armas 16 28 w2 r2');
        p.light('15 15.5 8 roxa .7 | 4 10 4 verde .3 | 4 19 4 verde .35 | 26 14 5 quente .35 | 26 20 4 quente .3 | 15 27 5 ciano .5');
        return p;
      }, -1]]
    }
  );
})();
