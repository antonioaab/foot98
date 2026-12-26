#!/bin/bash
# Roda no servidor: pergunta o usuario e a senha SMTP do Amazon SES, grava no config.env e testa.
# A senha nao aparece na tela, nem no historico, nem na lista de programas.
set -eu
cd "$(dirname "$0")/.."
servidor=${SMTP_SERVIDOR:-email-smtp.us-east-2.amazonaws.com:465}

read -rp 'Usuario SMTP (comeca com AKIA): ' usuario
read -rsp 'Senha SMTP (nao aparece enquanto cola): ' senha
echo
read -rp 'E-mail que vai receber um teste (Enter para pular): ' para
if [ -z "$usuario" ] || [ -z "$senha" ]; then echo 'Faltou o usuario ou a senha. Nada mudou.'; exit 1; fi

# a senha da Amazon tem / + =, que precisam ir codificados no endereco
codificar() { python3 -c 'import sys, urllib.parse; print(urllib.parse.quote(sys.stdin.read().strip(), safe=""))'; }
u=$(printf %s "$usuario" | codificar)
s=$(printf %s "$senha" | codificar)

umask 077
antes=$(mktemp ./config.antes.XXXX)
cp config.env "$antes"
novo=$(mktemp ./config.novo.XXXX)
grep -v '^SMTP_URL=' config.env > "$novo"
printf 'SMTP_URL=smtps://%s:%s@%s\n' "$u" "$s" "$servidor" >> "$novo"
mv "$novo" config.env

# confere numa copia a parte, antes de mexer no jogo que esta no ar
if docker compose run --rm --no-deps -T -e PARA="$para" foot98 node --disable-warning=ExperimentalWarning --input-type=module -e '
  const { createTransport } = await import("nodemailer")
  const posta = createTransport(process.env.SMTP_URL, { connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 })
  let etapa = 1 // 1: entrar; 2: mandar o teste
  try {
    await posta.verify()
    console.log("A Amazon aceitou o usuario e a senha.")
    etapa = 2
    if (process.env.PARA) {
      await posta.sendMail({ from: process.env.EMAIL_DE, to: process.env.PARA, subject: "Teste do Foot 98", text: "Se voce recebeu isto, o e-mail do Foot 98 esta funcionando." })
      console.log("Teste enviado.")
    }
  } catch (e) { console.error("Nao deu certo:", e.message); process.exit(etapa) }
' < /dev/null; then r=0; else r=$?; fi

if [ "$r" = 1 ]; then
  mv "$antes" config.env
  echo 'Voltei a configuracao de antes. O jogo nao mudou.'
  exit 1
fi
rm "$antes"
docker compose up -d
echo 'E-mail ligado no Foot 98.'
if [ "$r" = 2 ]; then echo 'So o e-mail de teste foi recusado: antes da liberacao, a Amazon so entrega a enderecos confirmados no SES.'; fi
