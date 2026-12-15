#!/usr/bin/env bash
# Certificado autofirmado para probar en la red local por HTTPS (la cámara del celular lo exige).
# Incluye localhost y las IP actuales del equipo. Se guarda en .certs/ (no se versiona).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .certs
SAN="DNS:localhost,IP:127.0.0.1"
# IP del equipo: `ip` en Linux, `ifconfig` en macOS
if command -v ip >/dev/null 2>&1; then IPS=$(ip -4 -o addr show scope global | awk '{print $4}' | cut -d/ -f1)
else IPS=$(ifconfig | awk '/inet / && $2 != "127.0.0.1" {print $2}'); fi
for ip in $IPS; do SAN="$SAN,IP:$ip"; done
openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj "/CN=MiTiendita local" \
  -addext "subjectAltName=$SAN" -keyout .certs/key.pem -out .certs/cert.pem 2>/dev/null
echo "Certificado listo para: $SAN"
