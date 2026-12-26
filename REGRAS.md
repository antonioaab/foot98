# Regras do Foot 98

Jogo de técnico de futebol no espírito do Elifoot 98, para uma liga entre amigos: cada um
ajusta o time quando puder e a rodada acontece sozinha, no dia e na hora combinados.

## Times e jogadores

São os do jogo original: 281 clubes e 5.241 jogadores, em `motor/times.json`. Quem cria a liga
escolhe de onde vêm os 32 clubes: Brasil, Portugal, Inglaterra, Itália ou os 32 mais fortes.

O arquivo original guarda o **nível do time** (1 a 20), não a força de cada jogador. A força sai
como em 1998: os clubes são postos em ordem de nível, cada lugar tem uma força (49 para o
primeiro, 5 para os últimos) e cada jogador recebe essa força, com até 3 pontos a mais ou a menos,
por sorteio. Pontaria, conduta, fragilidade e craque (★) saem do nome do jogador, também como lá.

Os amigos (1 a 8) recebem, por sorteio, clubes da 4ª divisão. Eles não são iguais: a força
média vai de 11 a 5.

## A temporada

4 divisões de 8 clubes: 14 rodadas de liga e 5 fases de Copa, 19 no total. Com duas por semana,
cerca de 10 semanas. Sobem 2 e descem 2.

## A rodada

No original cada técnico jogava na sua vez. Aqui todos decidem ao mesmo tempo, até o prazo.

- **Na hora**, só no próprio clube: pôr jogador em leilão, ampliar o estádio, pegar e pagar empréstimo.
- **Ordens secretas**, abertas no prazo: escalação, banco, trocas programadas, batedor, ingresso,
  resposta a pedido de aumento e lances por jogadores.

No prazo o servidor abre as ordens, joga as partidas, acerta as contas, fecha as transferências e
abre a janela seguinte. Quem não mandou ordens entra com o último time que usou, trocando só quem não
pode jogar.

Quem criou a liga pode **adiantar a rodada**, mas só depois que todos os técnicos mandarem ordens. Enquanto faltar
alguém, mudar os dias e o horário também não antecipa a rodada aberta: o novo horário vale a partir da seguinte.
Sozinho na liga, dá para jogar quando quiser.

A substituição vira instrução: "a partir do minuto 60, se estiver perdendo, sai Fulano e entra Beltrano".

Também dá para programar "se Fulano se machucar" e "se alguém for expulso".

## A rodada ao vivo

Quem cria a liga escolhe a **duração dos jogos** (na hora, 5, 10, 15, 30 ou 45 minutos, ou os 90 de verdade) e o
**tempo de parada** (30 segundos a 5 minutos). Dá para mudar depois; vale da rodada seguinte.

- Todos os jogos começam juntos, no prazo. A página mostra o seu jogo e o placar dos outros.
- Com a bola rolando, cada técnico pode trocar quando quiser.
- **Lesão, expulsão e pênalti param o jogo.** Na lesão e na expulsão, espera-se o técnico do time atingido;
  no pênalti, os dois: quem ataca pode escolher o batedor. Se não resta nada para decidir, o jogo não para.
- Todo amigo conta como presente, tenha ou não mandado ordens: recebe o aviso e pode entrar no meio do jogo.
- Quando todos respondem, o jogo volta. Se o tempo acaba, vale o programado; sem nada programado, na lesão
  entra o melhor reserva da posição, e o time nunca fica sem goleiro se houver um no banco.
- Os outros jogos seguem. O relógio não para: o tempo parado vira acréscimo (45+2'). Ele é convertido para o ritmo da
  liga: 1 minuto parado são 6 de jogo quando a partida dura 15 minutos.
- Durante a rodada, time e mercado ficam fechados.

## Demissões e convites

Como em 1998: depois de **10 jogos** no clube, o técnico que não vence e está com a **moral em 0,65 ou menos** é
demitido, desde que haja quem o substitua. A moral volta a 1 e a contagem recomeça.

- Um clube também pode querer um técnico em alta (moral de 1,25 ou mais) de um clube de 11 a 19 pontos mais fraco.
  Se for um amigo, ele recebe o convite e decide até o prazo; quem não responde fica onde está.
- O amigo demitido recebe três convites, de clubes entre os mais fracos. Se não escolher até o prazo, assume o primeiro.
  Assim ninguém fica de fora da rodada. No original, o desempregado esperava ser chamado.

- Vale para todos os clubes, não só os dos amigos: são cerca de 10 demissões por temporada (medido em 24 ligas simuladas).
  O demitido troca de lugar com quem o substitui ou fica sem emprego, à espera de um clube pequeno.
- O técnico do computador não muda a força do time: só a moral, que volta a 1.
- A aba Tabela mostra os técnicos da divisão, com jogos no cargo e situação, e a **dança dos técnicos**, com todas as trocas.
- Dois times de 1997 (Cruzeiro e Inter de Limeira) vieram do original sem o nome do técnico: aparece "Interino".

## Os juízes

São os 182 do jogo original. Cada jogo da rodada tem um, do país dos dois times; se faltar, ou se os
times forem de países diferentes, vem de um terceiro país (o Brasil só tem 11, para 16 jogos).

O quanto o juiz gosta de um time vai de 0 a 10 e sai das letras dos dois nomes, como em 1998: o mesmo
juiz gosta sempre dos mesmos times. A tela do time e a do jogo dizem para quem ele costuma puxar.

- **Original:** a conta de 1998. Mexe em pênaltis, expulsões e gols anulados, e o mandante sai na frente.
- **Melhorada:** até 50% a mais ou a menos de pênaltis a favor, e o contrário nos cartões.

## Os países

Quem cria a liga marca de que países são os clubes, como no original, até somar pelo menos 32. Jogam
os 32 de nível mais alto.

Há três elencos para escolher:

- **1997:** os 281 times que vinham com o Elifoot 98. Traz os erros de lá: o Enciso no gol, o Colo-Colo na Argentina.
- **1999:** 578 times, 128 do Brasil. Vieram do pacote "Elifoot 98 (1998) (PT) (André Elias)", do archive.org,
  que não diz de quando são: a temporada foi deduzida pelos jogadores (Dida no Corinthians, Dunga no Inter).
  As 59 seleções da Copa que estavam junto ficaram de fora.
- **2026:** os 60 clubes das séries A, B e C (`motor/times-26.json`), colhidos em 26-12-2026 na Wikipédia em
  inglês e em português; Floresta e Anápolis, no placardefutebol.com.br. Jogam 32, pela classificação final:
  1º ao 8º da Série A na 1ª divisão, 9º ao 16º na 2ª, os 8 primeiros da B na 3ª e os 8 primeiros da C na 4ª.
  Os clubes da Série A e da B estão com o elenco de novembro ou dezembro; os da C, em geral, com o do fim da
  participação deles (agosto a outubro). De cada um entram até 22 jogadores, dando preferência a capitães e
  à numeração mais baixa. Emprestados a outros clubes e a base ficaram de fora. As fontes divergem sobre
  vários técnicos; valeu a em inglês.

## As duas versões

| | Original | Melhorada |
|---|---|---|
| Partida | A conta de "gols merecidos" de 1998, com a moral ajudando | Chances minuto a minuto, com posse de bola |
| Formação | Atacar em massa rende mais (3-3-4, 5-0-5) | Nenhuma domina |
| Trocas e banco | 3 e 5 | 5 e 7 |
| Cartões | Só vermelho: 1 a 4 jogos, contando o próprio | 3 amarelos ou 1 vermelho: 1 jogo |
| Lesão | Até 19 jogos, e perde 10 de força | 1 a 4 jogos |
| Força depois do jogo | Quem joga cai e quem descansa sobe, em volta do que a posição na tabela pede | Resultado, descanso, companheiros de posição e sorte (abaixo) |
| Ingresso | De tabela | Você escolhe o preço, com centavos, de 50% a 300% da tabela |
| Copa | Prorrogação e pênaltis | Pênaltis; final em campo neutro |
| Prêmios | Campeão da 1ª, da Copa e artilheiro | Todas as divisões e cada fase da Copa |

### A força na Melhorada

Depois de cada jogo, de liga ou de Copa, soma-se para cada jogador (`motor/evolucao.ts`):

- **Resultado**, para quem jogou, já com o cansaço: contra um time igual, +0,3 na vitória, −0,1 no empate e −0,5 na derrota. A
  surpresa conta mais: com 10 pontos de vantagem, o favorito quase não ganha se vence e perde 0,8 se cai; o azarão ganha 0,6 e perde 0,2.
- **Descanso:** ficar fora dá 0,15. Machucado não descansa.
- **Companheiros:** 0,04 por ponto de diferença para a média dos outros da mesma posição, até 0,2. Entre melhores, sobe; entre piores, cai.
- **Veterano**, mais de 3 pontos acima da média do time: quando joga, perde 0,05 por ponto além desses 3, até 0,25.
- **Promessa**, mais de 3 pontos abaixo: ganha o mesmo quando joga, e metade disso parado.
- **Craque ★:** mais 0,2 quando joga e 0,1 parado; se a conta der queda, só metade vale.
- **Sorte:** até 0,8 para mais ou para menos, com os valores do meio mais comuns. O total é arredondado.

A colocação na tabela não entra na conta. Em ligas simuladas (`motor/regras.ts` guarda os pesos):

| | 1ª regra | 2ª regra | Esta |
|---|---|---|---|
| Jogadores que mudam de força por jogo | 33% | 62% | 27% |
| Distância que se abre entre campeão e último na temporada | 5,0 | 2,0 | 1,2 |
| Craque, numa temporada | +0,5 | +0,1 | +2,0 |

O campeão da 1ª se repete em 15% a 20% dos anos nas três (por puro acaso seriam 12,5%).

Para mudar a Melhorada, mexa em `motor/regras.ts` e rode os testes.

**Igual nas duas:** salário, valor, moral, público, estádio, juros de 5% por jogo, lances do computador
e preço pedido pelos clubes seguem as contas do original.

## Mercado

- **Leilão:** o jogador aparece para todos na janela seguinte. O computador também dá lance.
- **Compra direta:** os clubes do computador vendem pelo preço pedido. Na disputa, leva quem oferece mais.
- O maior lance vence e paga o que ofereceu; empate é sorteio; lance sem fundos cai.
- Quem chega ou ganha aumento só pode ser vendido na temporada seguinte.
- Elenco de 11 a 24 jogadores, com até 5 estrangeiros.
- **Últimas transferências:** tudo o que se negociou, por temporada, com o mínimo do leilão ou o preço pedido, o valor pago e
  quantos lances houve. Leilão sem comprador também aparece. Lance direto que não deu em nada continua segredo.

## O que a Original não tem igual a 1998

- Sem o Distrital, a divisão abaixo da 4ª: os últimos da 4ª ficam nela.
- O amigo demitido sempre recebe convites, e quem é chamado por outro clube tem até o prazo para responder.
- As paradas, as trocas ao vivo e os acréscimos não existiam: cada um jogava na sua vez.
- O juiz de cada jogo sai por sorteio entre os do país dos dois times; lá valia a ordem da lista.
- Um amigo pode comprar jogador que outro pôs em leilão; lá, técnicos humanos não negociavam entre si.
- Se faltar gente para jogar, sobem juniores.

## O que se vê do jogo dos outros

Ao vivo, todos veem as escalações dos dois times em campo, com as forças, e quem entrou, saiu ou levou cartão.
Antes do jogo a escalação é segredo; o banco dos outros é segredo sempre.
Os outros jogos vêm separados por divisão, a sua primeiro, com o público de cada um, que é definido no apito inicial.

## Ficou para depois

Editar jogadores e forças pelo admin, avisos no grupo do WhatsApp, entrada no meio da temporada.

## Fontes

As contas foram estudadas no [RetroFoot](https://github.com/juan-silveira/RetroFoot), que as conferiu com o jogo de
1998, e em [desvendando-elifoot-98](https://github.com/trsthales/desvendando-elifoot-98). O código é próprio.
Os times vieram do pacote do [elifoot98web](https://github.com/elifoot98web/elifoot98web), com `ferramentas/extrair-times.py`.
O Elifoot 98 é de André Elias; este projeto é de fã, gratuito e sem vínculo com ele.
A origem e as condições dos dados estão em [DADOS.md](DADOS.md).
