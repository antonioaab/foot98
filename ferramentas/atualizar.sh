#!/bin/bash
# Roda no servidor: copia o banco, monta a versao que chegou em ~/foot98.tgz e troca. Se a nova nao
# responder, volta a imagem de antes. Com uma rodada ao vivo, espera ela acabar (ate 25 minutos) antes de trocar.
set -eu
# o pacote pode vir por argumento (receber-deploy.sh); sem ele, o de sempre
pacote=${1:-$HOME/foot98.tgz}
cd ~/foot98
# um de cada vez, seja pelo botao do GitHub ou na mao
exec 9> "$HOME/.foot98-deploy.lock"
flock -n 9 || { echo 'Outra atualizacao esta em andamento. Nada mudou.'; exit 1; }
# sem contato, o aviso de privacidade do site ficaria sem ter a quem escrever
grep -q '^EMAIL_CONTATO=.' config.env || { echo 'Falta EMAIL_CONTATO no config.env do servidor. Nada mudou.'; exit 1; }
dc() { docker compose "$@" < /dev/null; }
# na duvida (erro ao ler o banco), diz que nao esta livre
livre() { dc exec -T foot98 node -e "process.exit(new (process.getBuiltinModule('node:sqlite').DatabaseSync)('/dados/foot98.db', { readOnly: true }).prepare('SELECT 1 FROM aovivo').get() ? 1 : 0)" 2> /dev/null; }
responde() { dc exec -T foot98 node -e "fetch('http://127.0.0.1:9898/api/eu').then((r) => process.exit(r.status === 401 ? 0 : 1), () => process.exit(1))"; }

dc exec -T foot98 node servidor/copia.ts /dados/backups
docker tag foot98-foot98:latest foot98-foot98:antes
tar xzf "$pacote" -C ~/foot98
rm "$pacote"
dc build --quiet --pull # --pull: traz as correcoes de seguranca da imagem de base
for i in $(seq 300); do if livre; then break; fi; sleep 5; done
if ! livre; then echo 'A rodada ao vivo nao acabou. A versao nova esta montada, mas nao entrou no ar.'; exit 1; fi
dc up -d
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 1
  if responde; then echo 'Versao nova no ar.'; docker image prune -f > /dev/null; exit 0; fi
done
echo 'A versao nova nao respondeu. Voltando a de antes.'
# o registro pode ter dado de gente: so aparece para quem esta no servidor, nunca no registro do GitHub
if [ -t 1 ]; then dc logs foot98 --tail 20; else echo 'Para ver o motivo, no servidor: docker compose logs foot98 --tail 50'; fi
docker tag foot98-foot98:antes foot98-foot98:latest
dc up -d --no-build
exit 1
