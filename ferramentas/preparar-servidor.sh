#!/bin/sh
# Prepara um Ubuntu novo para o Foot 98. Cole inteiro em "Add launch script" ao criar a maquina no
# Lightsail: roda uma vez, como root, na primeira partida. Nao tem senha nem segredo aqui.
# So sh simples, sem nada do bash: a Amazon nao diz com qual dos dois ela roda.
# O registro do que aconteceu fica em /var/log/cloud-init-output.log
set -eu
export DEBIAN_FRONTEND=noninteractive

# horario de Brasilia, para a copia e o reinicio cairem de madrugada
ln -sf /usr/share/zoneinfo/America/Sao_Paulo /etc/localtime
echo America/Sao_Paulo > /etc/timezone

# 1 GB de folga de memoria, para a montagem do jogo nao apertar a maquina
if [ ! -e /swapfile ]; then
  fallocate -l 1G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

# na primeira partida o Ubuntu pode estar usando o apt: tenta por ate 5 minutos
insistir() {
  n=0
  until "$@"; do
    n=$((n + 1))
    if [ "$n" -ge 20 ]; then return 1; fi
    sleep 15
  done
}

# o Docker do proprio Ubuntu, para entrar nas atualizacoes automaticas de seguranca
insistir apt-get update
insistir apt-get install -y tzdata cron unattended-upgrades docker.io docker-compose-v2 docker-buildx
systemctl enable --now docker cron

cat > /etc/apt/apt.conf.d/52foot98 <<'FIM'
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
Unattended-Upgrade::Automatic-Reboot "true";
Unattended-Upgrade::Automatic-Reboot-Time "05:00";
FIM

# o usuario do Ubuntu no Lightsail usa o docker sem sudo
if id ubuntu > /dev/null 2>&1; then usermod -aG docker ubuntu; fi

# copia diaria do banco, antes do horario de reinicio; guarda as 30 ultimas
cat > /etc/cron.d/foot98 <<'FIM'
15 4 * * * root cd /home/ubuntu/foot98 && docker compose exec -T foot98 node servidor/copia.ts /dados/backups 2>&1 | logger -t foot98-copia
FIM

echo 'Servidor pronto para o Foot 98.'
