#!/usr/bin/env bash
# Certificado autofirmado para probar en la red local por HTTPS (la cámara del celular lo exige).
# Incluye localhost y las IP actuales del equipo. Se guarda en .certs/ (no se versiona).
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .certs
SAN="DNS:localhost,IP:127.0.0.1"
for ip in $(ip -4 -o addr show scope global | awk '{print $4}' | cut -d/ -f1); do SAN="$SAN,IP:$ip"; done
openssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj "/CN=MiTiendita local" \
  -addext "subjectAltName=$SAN" -keyout .certs/key.pem -out .certs/cert.pem 2>/dev/null
echo "Certificado listo para: $SAN"
