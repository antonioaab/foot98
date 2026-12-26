# Foot 98

Jogo de técnico de futebol no navegador, no espírito do Elifoot 98, para uma liga entre amigos.
Cada um ajusta o time quando puder; a rodada acontece sozinha nos dias e no horário combinados,
na hora ou ao vivo, com trocas durante o jogo.

**Jogue em [foot98.com.br](https://foot98.com.br).** É grátis.

> [!IMPORTANT]
> **Este projeto é 100% vibecodado:** todo o código foi escrito por IA (Claude Code), a partir de
> conversa. Foi feito para **aprender e se divertir**, **sem nenhuma intenção de monetizar**.
> Não há anúncio, plano pago nem venda de dados. Leia o código com esse olhar, e desconfie dele como
> desconfiaria de qualquer projeto de estudo.

| Time | Rodada | Tabela |
|---|---|---|
| ![Tela do time](docs/telas/time.png) | ![Tela da rodada](docs/telas/rodada.png) | ![Tela da tabela](docs/telas/tabela.png) |

As telas usam contas de mentira.

## O que tem

- Ligas de 1 a 8 amigos, só por convite, com 32 clubes em 4 divisões e Copa.
- Duas versões de regras: a **Original**, com as contas de 1998, e a **Melhorada**.
- Rodada na hora ou ao vivo, com parada em lesão, expulsão e pênalti.
- Mercado com leilão, estádio, empréstimo, demissão e convite de outro clube.
- Avisos por e-mail.

As regras, e o que muda do original, estão em [REGRAS.md](REGRAS.md).

## Rodar no computador

Precisa do [Node](https://nodejs.org) 24 ou mais novo.

```sh
git clone https://github.com/antonioaab/foot98.git
cd foot98
npm ci
npm start        # http://localhost:9898
```

Não precisa configurar nada para jogar em casa. O banco é um arquivo em `dados/`.

| Variável | Para quê | Padrão |
|---|---|---|
| `URL_PUBLICA` | o endereço que vai nos convites; com `https`, o login exige conexão segura | `http://localhost:9898` |
| `SMTP_URL`, `EMAIL_DE` | mandar convites, avisos da rodada e troca de senha por e-mail | sem e-mail |
| `EMAIL_CONTATO` | o e-mail público do aviso de privacidade | sem e-mail |
| `ADMIN_EMAIL` | a conta que vê a página de números de uso | ninguém |
| `HOST`, `PORT` | onde escutar; `0.0.0.0` abre para a rede | `127.0.0.1`, `9898` |
| `PROXY` | `1` quando há um proxy na frente | |
| `FOOT98_DADOS` | pasta do banco | `dados` |

O servidor precisa estar ligado na hora da rodada. Se não estiver, joga **uma** quando voltar.

## Testar

```sh
npm test            # regras, equilíbrio, API de ponta a ponta e telas num navegador simulado
npm run tipos       # checagem de tipos
npx vite build      # monta as telas
```

## Como é por dentro

Node rodando TypeScript direto, `node:sqlite`, `node:test`, React com Vite e nodemailer. Um processo
só; no servidor, Docker Compose com Caddy.

| Pasta | O que tem |
|---|---|
| `motor/` | O jogo: funções puras, sem tela e sem banco. |
| `servidor/` | API, contas, convites, prazos e o que cada um pode ver. SQLite só em `banco.ts`. |
| `web/` | As telas, em React. |
| `testes/` | Os testes. |

Para pôr num servidor com o seu domínio, siga o [IMPLANTAR.md](IMPLANTAR.md). O porquê das escolhas
está em [docs/decisoes.md](docs/decisoes.md).

## Contribuir

1. Faça um fork e crie um branch (`git switch -c minha-mudanca`).
2. Ligue a conferência de segredos antes do push: `git config core.hooksPath .githooks`.
3. Mude o código, rode os testes e os tipos, e atualize a documentação no mesmo PR.
4. Abra o PR preenchendo o modelo (antes, depois, como testou, riscos).

Toda mudança entra por PR. O CI roda testes, tipos, montagem e busca de segredos. Nos testes, use
`@exemplo.com` e nomes inventados. Falha de segurança: veja [SECURITY.md](SECURITY.md).

Quem usa o Claude Code ou outro agente encontra o mapa do código e as regras em [AGENTS.md](AGENTS.md).

## Licença, dados e créditos

O **código** é livre sob a [GPL-3.0](LICENSE): pode copiar, usar, mudar e redistribuir, desde que o que
for distribuído continue aberto sob a mesma licença.

Os **dados de times, jogadores, técnicos e juízes** (`motor/*.json`) **não são criação deste projeto**
e a licença acima não vale para eles. Origem e condições em [DADOS.md](DADOS.md).

Projeto de fã, gratuito, **sem vínculo com o Elifoot nem com o seu autor, André Elias**, e sem vínculo
com clubes, federações ou jogadores citados.

Obrigado a quem abriu o caminho:

- [RetroFoot](https://github.com/juan-silveira/RetroFoot) (GPL-3.0): onde as contas do jogo de 1998 foram estudadas.
- [desvendando-elifoot-98](https://github.com/trsthales/desvendando-elifoot-98): estudo do jogo original.
- [elifoot98web](https://github.com/elifoot98web/elifoot98web): o pacote de onde saíram os times de 1997.
