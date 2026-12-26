# Pôr no ar com domínio próprio

São quatro contas: o **domínio** (o endereço), o **servidor** (o computador ligado o dia todo), o
**e-mail** (quem entrega convites e avisos) e o **vigia** (avisa se o site cair). Preços
consultados em 24-12-2026; confira na tela antes de pagar.

| O quê | Sugestão | Preço |
|---|---|---|
| Domínio `.com.br` | [Registro.br](https://registro.br/ajuda/pagamento-de-dominio/) | R$ 40 por 1 ano, R$ 76 por 2 |
| Servidor | [Amazon Lightsail](https://aws.amazon.com/lightsail/pricing/), Ohio, 1 GB, com IPv4 | US$ 7 por mês, mais US$ 0,05 por GB de backup |
| E-mail | [Amazon SES](https://aws.amazon.com/ses/pricing/), plano Essentials | US$ 0,16 por 1.000 e-mails |
| Vigia | [UptimeRobot](https://uptimerobot.com/pricing/), plano gratuito | grátis, confere a cada 5 minutos |

O jogo é um processo só, com SQLite: parado, usa cerca de 45 MB de memória. Uma rodada ao vivo com
8 amigos manda, na simulação, 22 e-mails em média e 30 no máximo.

## 1. Contas (só o dono faz: têm senha e pagamento)

1. **Domínio.** No Registro.br, crie a conta, procure um nome livre e pague (Pix, cartão ou boleto).
2. **Conta na Amazon.** Em aws.amazon.com, com o seu e-mail pessoal e um cartão.
   - Escolha o **plano pago** ("Paid plan"). No gratuito, a conta fecha em 6 meses ou quando os
     créditos acabam, e o servidor vai junto.
   - Conta nova ganha US$ 100 em créditos, que valem para o Lightsail, e até outros US$ 100 por
     [atividades](https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/free-tier-plans-activities.html)
     de US$ 20, no quadro "Explore AWS" da página inicial. Apague o que criar em cada uma, menos o
     orçamento. Os créditos têm prazo: veja em Billing > Credits.
   - Não ligue limite mensal de gasto que pausa os serviços: ele desligaria o jogo. Prefira um
     alerta por e-mail (Billing > Budgets).
   - Conta nova só abre uma região (para o Brasil, Ohio, nos EUA). Fique com ela. São Paulo exige os
     [recursos avançados](https://docs.aws.amazon.com/accounts/latest/reference/activate-advanced-features.html):
     não têm volta, transformam a conta numa organização, com outra conta para administrar, e
     encerram os créditos por atividades. Não vale a pena para este jogo.
   - Ligue a verificação em duas etapas: nome da conta > Security credentials > Assign MFA device.
3. **Servidor.** No Lightsail, "Create instance":
   - região Ohio (a que já vem), Linux, "OS Only", Ubuntu 24.04 LTS;
   - em "Add launch script", cole todo o arquivo
     [ferramentas/preparar-servidor.sh](ferramentas/preparar-servidor.sh). Ele instala o Docker, as
     atualizações de segurança (com reinício às 5h, se preciso), a folga de memória e a cópia diária;
   - rede com IPv4 ("dual-stack"), plano de 1 GB, nome `foot98`.
   Depois de criada:
   - Networking > "Create static IP", preso à máquina: sem ele, o endereço muda se ela for desligada;
   - na máquina, aba Networking, "Add rule" no IPv4 Firewall e no IPv6 Firewall: TCP, porta **443**. A 80 e a 22 já vêm abertas;
   - aba Snapshots > "Automatic snapshots" > ligar. Ficam as 7 últimas cópias diárias.
4. **E-mail.** No Amazon SES, em Ohio: cadastre o domínio (Identities), copie os três `CNAME` para o
   DNS e peça o acesso à produção; sem ele, só chegam e-mails a endereços confirmados. Depois, em
   "SMTP settings", crie as credenciais SMTP. O Resend serve de reserva, se a Amazon recusar.
5. **Vigia.** No UptimeRobot, crie um monitor HTTP com o endereço do jogo, quando ele já estiver no ar.

## 2. Domínio apontando para o servidor

Na zona DNS do Registro.br, ative o modo avançado e crie as entradas abaixo. Elas podem ser salvas
na hora, mas só valem quando o domínio termina de passar para os servidores novos, cerca de 2 horas
depois. Só então ligue o Caddy, para o certificado sair de primeira. Crie:

- um registro `A` com o nome vazio (o próprio `foot98.com.br`) e o IP estático;
- os três `CNAME` que o SES mostrar e um `TXT` `_dmarc` com `v=DMARC1; p=none;`. Sem eles, os e-mails
  não saem ou caem no spam.

## 3. Jogo no servidor

1. O preparo já rodou sozinho na criação da máquina. Para conferir, na máquina ("Connect using SSH"):
   `tail -5 /var/log/cloud-init-output.log` mostra "Servidor pronto para o Foot 98".
2. Copie o jogo para `/home/ubuntu/foot98`. No seu computador, na pasta do repositório,
   `git archive --format=tar.gz -o foot98.tgz HEAD` gera o pacote só com o que está no repositório.
   Mande o `foot98.tgz` para o servidor (botão "Upload file" do terminal do Lightsail, ou `scp`) e rode
   lá `mkdir -p ~/foot98 && tar xzf ~/foot98.tgz -C ~/foot98`.
3. Ainda no servidor, `cd ~/foot98` e `cp config.exemplo.env config.env` e preencha a `URL_PUBLICA`, o `EMAIL_DE` e o `EMAIL_CONTATO` (o e-mail
   público do aviso de privacidade). A senha do e-mail
   entra depois, com `bash ferramentas/ligar-email.sh`: ele pergunta, testa e só então liga.
4. `docker compose up -d --build`. O Caddy obtém e renova o certificado HTTPS sozinho.
5. Abra o site e crie a sua conta. O cadastro é aberto: qualquer pessoa pode criar conta e ligas.
6. Confira a cópia do banco com o primeiro comando da tabela "No dia a dia". A diária sai às 4h15.

Antes de convidar os amigos, teste: um convite para o seu próprio e-mail, uma rodada ao vivo e
`sudo reboot`. O site tem de voltar sozinho.

## Subir pelo GitHub

Abra quantos PRs quiser e junte na `main` quando estiverem prontos: **juntar não põe nada no ar**.
Para subir, vá na aba **Actions > Subir para o servidor > Run workflow** (dá pelo navegador do celular).
Ele roda o CI de novo na `main`, manda o pacote ao servidor e roda o `ferramentas/atualizar.sh`, que
copia o banco, espera a rodada ao vivo acabar (até 25 minutos) e volta atrás se a versão nova não
responder. Evite apertar durante uma rodada. Cancelar a execução no GitHub **não** desfaz nem para o que
já está rodando no servidor. O que o Docker disse fica só no servidor, em `~/foot98-deploy.log`.

O botão só aparece depois que o `deploy.yml` está na `main`.

### Preparar, uma vez só

Os valores secretos vão direto do seu computador ou do servidor para o GitHub. Não cole em conversa,
PR ou arquivo do projeto. Os segredos ficam no *environment* `production`, que só a `main` usa.

Os comandos "no seu computador" são para Linux ou Mac (no Windows, use o WSL) e precisam do
[GitHub CLI](https://cli.github.com) já conectado (`gh auth login`).

Num repositório novo (uma cópia deste), faça antes, no GitHub:

- **Settings > Environments > New environment**: `production`; em *Deployment branches*, só `main`.
- **Settings > Rules > Rulesets**: proteja a `main`, exigindo PR e as checagens `testes` e `segredos`,
  sem force push. Em repositório privado, isso pede o GitHub Pro.

E troque `antonioaab/foot98` pelo nome do seu nos comandos.

1. **No servidor** ("Connect using SSH" no Lightsail), ponha o contato do aviso de privacidade e instale
   o recebedor. Sem o contato, a atualização recusa e nada muda.

   ```sh
   nano ~/foot98/config.env   # acrescente a linha EMAIL_CONTATO=seu@email e salve
   nano ~/receber-deploy.sh   # cole o conteúdo de ferramentas/receber-deploy.sh e salve
   chmod 700 ~/receber-deploy.sh
   ```

2. **No seu computador**, crie uma chave só para o deploy (não use a chave de sempre):

   ```sh
   ssh-keygen -t ed25519 -N '' -C github-foot98 -f ~/foot98-deploy
   cat ~/foot98-deploy.pub
   ```

3. **No servidor**, autorize essa chave só para o recebedor. Troque o fim da linha pelo que o `cat`
   mostrou (a parte pública, que começa com `ssh-ed25519`):

   ```sh
   echo 'command="/home/ubuntu/receber-deploy.sh",restrict COLE_AQUI_A_CHAVE_PUBLICA' >> ~/.ssh/authorized_keys
   ```

4. **No servidor**, pegue a identidade dele, para o GitHub não falar com um impostor:

   ```sh
   cat /etc/ssh/ssh_host_ed25519_key.pub
   ```

5. **No seu computador**, grave os três segredos. Nos dois últimos, o `gh` pergunta o valor: em
   `DEPLOY_HOST`, o IP estático do servidor; em `DEPLOY_KNOWN_HOSTS`, o mesmo IP, um espaço e a linha
   do passo 4.

   ```sh
   gh secret set DEPLOY_SSH_KEY --env production -R antonioaab/foot98 < ~/foot98-deploy
   gh secret set DEPLOY_HOST --env production -R antonioaab/foot98
   gh secret set DEPLOY_KNOWN_HOSTS --env production -R antonioaab/foot98
   ```

6. Apague a chave do computador (ela já está no GitHub): `rm ~/foot98-deploy ~/foot98-deploy.pub`.
7. **Firewall:** no Lightsail, aba Networking, a porta 22 precisa aceitar qualquer endereço IPv4, porque
   os computadores do GitHub não têm IP fixo. Confira que o servidor só aceita chave:
   `sudo sshd -T | grep -i '^passwordauthentication'` deve responder `no`.

**O que essa chave pode:** ela não abre um terminal, mas quem a tiver manda um pacote qualquer, e o
servidor o executa. Trate como a senha do servidor. Para cancelar, apague a linha `github-foot98` de
`~/.ssh/authorized_keys`.

## Se cair

O jogo e o Caddy voltam sozinhos se pararem com erro ou se a máquina reiniciar. A rodada ao vivo é gravada
a cada mudança. Na volta, ela é posta em dia com o relógio: os minutos perdidos são jogados e as
paradas que venceram seguem o que estava programado. Ninguém perde a liga, mas quem estava
assistindo perde a chance de mexer naquele intervalo.

Se a máquina se perder, crie outra a partir do último snapshot, prenda nela o IP estático e refaça
o firewall. Perde-se, no pior caso, o que aconteceu desde a cópia do dia.

## No dia a dia

| Para | Comando |
|---|---|
| Copiar o banco | `docker compose exec foot98 node servidor/copia.ts /dados/backups` |
| Ver os números de uso | `docker compose exec foot98 node --disable-warning=ExperimentalWarning servidor/uso.ts` (últimos 7 dias e total) |
| Ver os números pelo celular | ponha `ADMIN_EMAIL=seu@email` no `config.env` do servidor e rode `docker compose up -d`; entre com a conta desse e-mail (confirmado) e toque em **Números de uso**, em "Sua conta" |
| Apagar os dados de quem pediu | `docker compose exec foot98 node servidor/apagar.ts pessoa@exemplo.com`; confira e repita com `sim` no fim |
| Senha esquecida de quem não tem e-mail | `docker compose exec foot98 node servidor/link.ts senha "51 99999-8888"` |
| Atualizar | mande o pacote novo para `~/foot98.tgz` e rode `bash ~/foot98/ferramentas/atualizar.sh`: copia o banco, troca a versão e volta à anterior se a nova não responder. Precisa do `EMAIL_CONTATO` no `config.env`. Fora do horário da rodada |

As cópias do banco ficam no próprio servidor; quem as guarda fora dele é o snapshot. Em outro
fornecedor, confira se há backup automático e com que frequência.

## Dados das pessoas

O banco guarda nome, e-mail e celular de quem joga. O contato só aparece para o dono da conta e,
enquanto o convite está em aberto, para quem convidou. As senhas ficam com scrypt; sessões,
convites e links de senha, só como resumo. O contato de quem foi convidado some quando o convite é usado, ou um mês
depois de vencer. Ainda não há tela para apagar a conta: use o comando da tabela.

Para medir o uso, o jogo também anota o que cada conta faz (abriu a liga, mandou ordens, assistiu),
sem nome, e-mail nem celular, e apaga depois de 13 meses. A lista do que é anotado está em `servidor/medicao.ts`.
