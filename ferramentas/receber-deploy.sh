#!/bin/bash
# Roda no servidor, e e a unica coisa que a chave do GitHub consegue chamar (command= no authorized_keys).
# Recebe o pacote pela entrada, confere se chegou inteiro e roda o atualizar.sh que veio nele.
# Instale em ~/receber-deploy.sh, fora da pasta do jogo, para uma versao nova nao trocar este arquivo.
set -eu
umask 077
pasta=$(mktemp -d "$HOME/.deploy.XXXXXX")
trap 'rm -f "$pasta/pacote.tgz" "$pasta/atualizar.sh"; rmdir "$pasta"' EXIT

head -c 30000000 > "$pasta/pacote.tgz" # o repositorio empacotado tem poucos MB
if ! gzip -t "$pasta/pacote.tgz" 2> /dev/null || ! tar xzOf "$pasta/pacote.tgz" ferramentas/atualizar.sh > "$pasta/atualizar.sh"; then
  echo 'O pacote chegou incompleto. Nada mudou.'
  exit 1
fi
bash "$pasta/atualizar.sh" "$pasta/pacote.tgz" < /dev/null
