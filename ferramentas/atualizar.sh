#!/bin/bash
# Roda no servidor: copia o banco, monta a versao que chegou em ~/foot98.tgz e troca. Se a nova nao
# responder, volta a de antes. Com uma rodada ao vivo, espera ela acabar (ate 25 minutos) antes de trocar.
# O que o Docker diz vai para ~/foot98-deploy.log e fica no servidor: a saida deste script aparece no
# registro publico do GitHub, e o Docker as vezes repete linhas do config.env ao reclamar.
set -eu
# o recebedor usa umask 077; sem isto os arquivos chegariam sem leitura e o conteiner nao abriria o codigo
umask 022
# o pacote pode vir por argumento (receber-deploy.sh); sem ele, o de sempre
pacote=${1:-$HOME/foot98.tgz}
cd ~/foot98
# um de cada vez, seja pelo botao do GitHub ou na mao
exec 9> "$HOME/.foot98-deploy.lock"
flock -n 9 || { echo 'Outra atualizacao esta em andamento. Nada mudou.'; exit 1; }
# sem contato, o aviso de privacidade do site ficaria sem ter a quem escrever
grep -q '^EMAIL_CONTATO=.' config.env || { echo 'Falta EMAIL_CONTATO no config.env do servidor. Nada mudou.'; exit 1; }

registro=$HOME/foot98-deploy.log
: > "$registro"
chmod 600 "$registro"
guardado=$(mktemp -d)
fim() {
  r=$?
  rm -f "$guardado/compose.yaml" "$guardado/Caddyfile"
  rmdir "$guardado"
  if [ "$r" != 0 ]; then echo 'O motivo, se o Docker reclamou, esta no servidor: cat ~/foot98-deploy.log'; fi
}
trap fim EXIT

dc() { docker compose "$@" < /dev/null >> "$registro" 2>&1; }
# na duvida (erro ao ler o banco), diz que nao esta livre
livre() { dc exec -T foot98 node -e "process.exit(new (process.getBuiltinModule('node:sqlite').DatabaseSync)('/dados/foot98.db', { readOnly: true }).prepare('SELECT 1 FROM aovivo').get() ? 1 : 0)"; }
responde() { dc exec -T foot98 node -e "fetch('http://127.0.0.1:9898/api/eu').then((r) => process.exit(r.status === 401 ? 0 : 1), () => process.exit(1))"; }

# com o jogo caido, ainda e preciso conseguir copiar o banco e consertar
if dc exec -T foot98 true; then de_pe=1; dc exec -T foot98 node servidor/copia.ts /dados/backups
else de_pe=0; dc run --rm --no-deps -T foot98 node servidor/copia.ts /dados/backups; fi

# a volta e para a imagem do conteiner que existe agora, e nao para a ultima que foi montada
atual=$(docker compose ps -a -q foot98 < /dev/null 2>> "$registro")
imagem=$(docker inspect -f '{{.Image}}' "$atual" 2>> "$registro") || imagem=foot98-foot98:latest
docker tag "$imagem" foot98-foot98:antes
cp compose.yaml Caddyfile "$guardado/"
voltar() {
  cp "$guardado/compose.yaml" "$guardado/Caddyfile" .
  docker tag foot98-foot98:antes foot98-foot98:latest
}

tar xzf "$pacote" -C ~/foot98
rm "$pacote"
mudou_caddy=0
cmp -s Caddyfile "$guardado/Caddyfile" || mudou_caddy=1
dc build --quiet --pull || { voltar; echo 'A versao nova nao montou. Nada mudou no ar.'; exit 1; } # --pull: correcoes da imagem de base
dc pull --quiet caddy || echo 'Nao consegui conferir se ha Caddy mais novo; sigo com o que esta.'
if [ "$mudou_caddy" = 1 ]; then
  dc run --rm --no-deps -T caddy caddy validate --config /etc/caddy/Caddyfile || { voltar; echo 'O Caddyfile novo tem erro. Nada mudou no ar.'; exit 1; }
fi

if [ "$de_pe" = 1 ]; then
  for i in $(seq 300); do if livre; then break; fi; sleep 5; done
  if ! livre; then voltar; echo 'A rodada ao vivo nao acabou. Nada mudou no ar: tente de novo depois dela.'; exit 1; fi
fi

# o Caddy so ve o Caddyfile novo se for recriado
caddy_de_novo() { [ "$mudou_caddy" = 0 ] || dc up -d --no-build --force-recreate caddy; }
sobe() {
  dc up -d || return 1
  caddy_de_novo || return 1
  for i in 1 2 3 4 5 6 7 8 9 10; do
    sleep 1
    if responde; then return 0; fi
  done
  return 1
}

if sobe; then echo 'Versao nova no ar.'; docker image prune -f >> "$registro" 2>&1; exit 0; fi
echo 'A versao nova nao respondeu. Voltando a de antes.'
dc logs foot98 --tail 30 || true
# o registro pode ter dado de gente: so aparece para quem esta no servidor
if [ -t 1 ]; then tail -30 "$registro"; fi
voltar
dc up -d --no-build
caddy_de_novo
exit 1
