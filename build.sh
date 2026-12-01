#!/usr/bin/env bash
set -euo pipefail

mkdir -p dist

echo "Compilando binário Linux (amd64)..."
CGO_ENABLED=0 GOOS=linux GOARCH=amd64 go build -ldflags="-s -w" -o dist/controle-financas-linux-amd64 .

echo "Compilando binário Windows (.exe amd64)..."
CGO_ENABLED=0 GOOS=windows GOARCH=amd64 go build -ldflags="-s -w" -o dist/controle-financas-windows-amd64.exe .

chmod +x dist/controle-financas-linux-amd64

echo "Builds gerados em ./dist:"
ls -lh dist/
