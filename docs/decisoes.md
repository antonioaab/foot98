# Registro de decisões

Uma linha por escolha que alguém poderia querer desfazer sem saber o motivo. A mais nova em cima.
Para mudar uma decisão, acrescente outra; não reescreva a antiga.

| Data | Decisão | Por quê |
|---|---|---|
| 26-12-2026 | Repositório público, com a `main` protegida (PR e CI obrigatórios) | O dono confirmou a licença e os dados depois de ver o que ia ficar público |
| 26-12-2026 | Deploy por botão no GitHub (`workflow_dispatch`), por SSH com uma chave presa a um comando | Merge não sobe nada, o resultado aparece no GitHub e não precisa de programa novo no servidor. A outra opção séria, o servidor buscar sozinho a versão nova, não guarda chave no GitHub, mas não mostra lá se deu certo |
| 26-12-2026 | Código sob GPL-3.0 | As contas do jogo foram estudadas no RetroFoot, que é GPL-3.0, e várias seguem o mesmo passo a passo |
| 26-12-2026 | Dados de times e juízes ficam no repositório, fora da licença, com a origem em `DADOS.md` | Sem eles o jogo não roda para quem copiar |
| 26-12-2026 | O e-mail de contato vem de `EMAIL_CONTATO`, e a atualização do servidor não anda sem ele | Quem copia o jogo não publica o contato de outra pessoa, e o site não fica sem contato |
| 26-12-2026 | Medir o uso no próprio SQLite, sem serviço de fora | Sem mensalidade e sem dado saindo do servidor |
| antes de 26-12-2026 | Um processo só, com SQLite, num servidor de 1 GB | Barato e simples para uma liga entre amigos |
| antes de 26-12-2026 | O Node roda o TypeScript direto, sem montar o servidor | Menos ferramentas |
| antes de 26-12-2026 | `motor/` só com funções puras | Dá para testar milhares de rodadas e repetir qualquer uma pela semente |
| antes de 26-12-2026 | Duas versões de regras: Original e Melhorada | Manter o jogo de 1998 sem deixar de equilibrar |
