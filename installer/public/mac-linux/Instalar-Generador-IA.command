#!/usr/bin/env bash
set -e

REPO_URL="https://github.com/oscarmachucaluque-del/Generador-de-webs-con-ia.git"
DIR="$HOME/Generador-de-webs-con-ia"

echo ""
echo "  ============================================"
echo "   Instalador del Generador de Webs con IA"
echo "  ============================================"
echo ""

if ! command -v git >/dev/null 2>&1; then
  echo "  [ERROR] Necesitas Git: https://git-scm.com/downloads"
  read -r -p "Pulsa Enter para salir..."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "  [ERROR] Necesitas Node.js 18 o superior: https://nodejs.org"
  read -r -p "Pulsa Enter para salir..."
  exit 1
fi

if [ ! -d "$DIR/.git" ]; then
  echo "  [1/3] Descargando el proyecto..."
  git clone --depth 1 "$REPO_URL" "$DIR" || {
    echo "  [ERROR] No se pudo descargar el proyecto."
    echo "  Si el repositorio es privado, inicia sesion antes con: gh auth login"
    read -r -p "Pulsa Enter para salir..."
    exit 1
  }
else
  echo "  [1/3] El proyecto ya estaba descargado, actualizando..."
  cd "$DIR"
  git pull
fi

cd "$DIR"
echo "  [2/3] Instalando dependencias..."
npm install --no-audit --no-fund

echo "  [3/3] Arrancando el servidor..."
( sleep 4; open http://localhost:3000 2>/dev/null || xdg-open http://localhost:3000 2>/dev/null ) &
echo ""
echo "  Listo. El generador esta en http://localhost:3000"
echo "  Deja esta ventana abierta mientras lo uses. Para pararlo, pulsa Ctrl+C."
echo ""
npm start
