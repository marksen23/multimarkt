#!/usr/bin/env bash
# pg_dump/pg_restore/psql 16 for the backup round trip.
#
# ubuntu-latest may be a release that no longer ships postgresql-client-16
# (26.04 "resolute" does not). Order:
#   1. The distro package, when it exists (24.04).
#   2. PGDG for this release. If that suite is not published yet, noble-pgdg.
#   3. The client binaries inside postgres:16-alpine, so the job still runs
#      when apt cannot install the packages.

set -euo pipefail

client_ok() {
  command -v pg_dump >/dev/null 2>&1 \
    && command -v pg_restore >/dev/null 2>&1 \
    && command -v psql >/dev/null 2>&1 \
    && pg_dump --version | grep -q ' 16\.' \
    && pg_restore --version | grep -q ' 16\.'
}

install_docker_client() {
  local docker_bin="docker"
  if ! docker info >/dev/null 2>&1; then
    if ! sudo docker info >/dev/null 2>&1; then
      echo "postgresql-client-16 ist nicht installierbar und Docker fehlt." >&2
      exit 1
    fi
    docker_bin="sudo docker"
  fi
  if ! ${docker_bin} image inspect postgres:16-alpine >/dev/null 2>&1; then
    ${docker_bin} pull postgres:16-alpine
  fi

  local wrapper
  wrapper="$(mktemp)"
  cat >"$wrapper" <<EOF
#!/bin/bash
set -euo pipefail
tool=\$(basename "\$0")
args=(run --rm --network host -i --user "\$(id -u):\$(id -g)" -e HOME=/tmp -w /tmp -v /tmp:/tmp)
if [[ -d /home/runner/work ]]; then
  args+=(-v /home/runner/work:/home/runner/work)
fi
for var in PGPASSWORD PGHOST PGPORT PGUSER PGDATABASE PGSSLMODE; do
  if [[ -n "\${!var-}" ]]; then
    args+=(-e "\${var}=\${!var}")
  fi
done
exec ${docker_bin} "\${args[@]}" postgres:16-alpine "\$tool" "\$@"
EOF
  sudo mv "$wrapper" /usr/local/bin/pg-client-16
  sudo chmod 755 /usr/local/bin/pg-client-16
  local tool
  for tool in pg_dump pg_restore psql; do
    sudo ln -sfn pg-client-16 "/usr/local/bin/${tool}"
  done
  hash -r
}

export DEBIAN_FRONTEND=noninteractive

if client_ok; then
  pg_dump --version
  pg_restore --version
  exit 0
fi

sudo apt-get update

if sudo apt-get install -y postgresql-client-16 && client_ok; then
  pg_dump --version
  pg_restore --version
  exit 0
fi

echo "Das Ubuntu-Paket postgresql-client-16 fehlt. PGDG wird benutzt."

sudo apt-get install -y ca-certificates curl
sudo install -d /usr/share/postgresql-common/pgdg
sudo curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc \
  https://www.postgresql.org/media/keys/ACCC4CF8.asc
sudo chmod a+r /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc

# shellcheck disable=SC1091
. /etc/os-release
suite="${VERSION_CODENAME}-pgdg"
if ! curl -fsSL -o /dev/null "https://apt.postgresql.org/pub/repos/apt/dists/${suite}/Release"; then
  echo "PGDG hat keine Suite ${suite}. Es gilt noble-pgdg."
  suite="noble-pgdg"
fi

echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt ${suite} main" \
  | sudo tee /etc/apt/sources.list.d/pgdg.list >/dev/null

sudo apt-get update
if sudo apt-get install -y postgresql-client-16 && client_ok; then
  pg_dump --version
  pg_restore --version
  exit 0
fi

echo "PGDG-Pakete ließen sich nicht installieren. Der Client kommt aus postgres:16-alpine."
install_docker_client
client_ok
pg_dump --version
pg_restore --version
