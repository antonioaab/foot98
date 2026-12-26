#!/usr/bin/env bash
# Procura senha, chave e e-mail de gente em todo o historico, com o gitleaks. Roda no CI e antes de
# cada push (.githooks/pre-push). Na primeira vez baixa o programa do GitHub e confere a soma.
# As regras estao em .gitleaks.toml.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

versao=8.30.1
case "$(uname -s)-$(uname -m)" in
  Linux-x86_64) alvo=linux_x64 soma=551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb ;;
  Linux-aarch64) alvo=linux_arm64 soma=e4a487ee7ccd7d3a7f7ec08657610aa3606637dab924210b3aee62570fb4b080 ;;
  Darwin-arm64) alvo=darwin_arm64 soma=b40ab0ae55c505963e365f271a8d3846efbc170aa17f2607f13df610a9aeb6a5 ;;
  Darwin-x86_64) alvo=darwin_x64 soma=dfe101a4db2255fc85120ac7f3d25e4342c3c20cf749f2c20a18081af1952709 ;;
  *) echo "Sem gitleaks para este computador." >&2; exit 1 ;;
esac

pasta="${XDG_CACHE_HOME:-$HOME/.cache}/foot98/gitleaks-$versao"
if [ ! -x "$pasta/gitleaks" ]; then
  mkdir -p "$pasta"
  curl -fsSL -o "$pasta/pacote.tgz" "https://github.com/gitleaks/gitleaks/releases/download/v$versao/gitleaks_${versao}_$alvo.tar.gz"
  if command -v sha256sum > /dev/null; then echo "$soma  $pasta/pacote.tgz" | sha256sum -c - > /dev/null
  else echo "$soma  $pasta/pacote.tgz" | shasum -a 256 -c - > /dev/null; fi
  tar xzf "$pasta/pacote.tgz" -C "$pasta" gitleaks
  rm "$pasta/pacote.tgz"
fi

"$pasta/gitleaks" git --no-banner --redact --verbose --log-opts=--all .
