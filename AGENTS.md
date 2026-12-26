# Guia para agentes (e gente)

Foot 98: jogo de técnico de futebol no navegador, no ar em https://foot98.com.br, com gente de verdade
usando. O dono está aprendendo sobre servidor e domínio: explique em linguagem simples, em pt-BR.

## Mapa

| Onde | O que é |
|---|---|
| `motor/` | O jogo, em funções puras. `liga.ts` (rodada), `partida.ts` (o jogo minuto a minuto), `dinheiro.ts`, `regras.ts` |
| `servidor/` | `principal.ts` liga tudo, `http.ts` as rotas, `salas.ts` as ligas, `aovivo.ts`, `contas.ts`, `banco.ts` (todo o SQL) |
| `web/` | Telas em React: `App.tsx`, `telas/` |
| `testes/` | `node:test`; `telas.teste.ts` clica nas telas num navegador simulado |
| `ferramentas/` | Scripts do servidor e de manutenção |

## Comandos

```sh
npm ci && npm start                 # http://localhost:9898
npm test                            # uns 30 s
npm run tipos
npx vite build
bash ferramentas/conferir-segredos.sh
```

## Regras de ouro

1. **A documentação é a fonte da verdade** e muda no mesmo PR que o código: `REGRAS.md` (regras do
   jogo), `IMPLANTAR.md` (servidor), `README.md`, `DADOS.md`. Escolha nova ou mudada vai em `docs/decisoes.md`.
2. Toda mudança entra por **PR**, com o modelo preenchido, CI verde e o diff revisado (`/code-review`).
3. Teste junto com a mudança. Mudou regra do jogo, os testes de equilíbrio precisam continuar passando.
4. O `motor/` não lê banco, rede nem relógio; o acaso vem da semente.
5. SQL só em `servidor/banco.ts` (a exceção é `numeros.ts`, que só lê). Banco antigo continua abrindo.
6. O que um jogador não pode ver (escalação, ordens, contato dos outros) não sai do servidor.
7. O código roda direto no Node: só a sintaxe de TypeScript que dá para apagar (sem `enum`, sem `namespace`).
8. Siga o estilo do arquivo: nomes e comentários em português, comentários do código sem acento.
9. Antes de criar dependência, veja se o Node ou o que já existe resolve.

## Nunca

- Escrever no repositório senha, chave, e-mail, telefone, IP do servidor ou dado de quem joga. Nos
  testes, use `@exemplo.com` e nomes inventados.
- Ler ou mostrar `config.env`, arquivos de ambiente, `dados/`, `backups/` ou chaves.
- Fazer push direto na `main`, forçar push ou apagar histórico.
- Subir para o servidor sem o dono pedir, ou durante uma rodada ao vivo.
- Enfraquecer o que protege o servidor (`compose.yaml`, cabeçalhos, limites de tentativas) sem dizer
  claramente no PR.
- Inventar número, fonte ou resultado de teste.
