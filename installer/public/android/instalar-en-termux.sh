#!/data/data/com.termux/files/usr/bin/bash
set -e

REPO_URL="https://github.com/oscarmachucaluque-del/Generador-de-webs-con-ia.git"
BRANCH="vibe/generador-webs-98c68d"
DIR="$HOME/Generador-de-webs-con-ia"

echo ""
echo "  ============================================"
echo "   Instalador del Generador de Webs con IA"
echo "   (Android · Termux)"
echo "  ============================================"
echo ""

command -v pkg >/dev/null 2>&1 || {
  echo "  [ERROR] Este script debe ejecutarse dentro de Termux."
  exit 1
}

echo "  [1/4] Instalando Node.js y Git (puede tardar unos minutos)..."
pkg update -y >/dev/null 2>&1 || true
pkg install -y nodejs-lts git >/dev/null 2>&1 || pkg install -y nodejs git

if [ ! -d "$DIR/.git" ]; then
  echo "  [2/4] Descargando el proyecto desde GitHub..."
  git clone --depth 1 -b "$BRANCH" "$REPO_URL" "$DIR"
else
  echo "  [2/4] El proyecto ya estaba descargado, actualizando..."
  cd "$DIR"
  git pull
fi

cd "$DIR"
echo "  [3/4] Instalando dependencias..."
npm install --no-audit --no-fund

echo "  [4/4] Arrancando el generador en tu móvil..."
echo ""
echo "  ✅ Listo. Abre en tu navegador:  http://localhost:3000"
echo "  Deja Termux abierta mientras lo uses. Para parar: Ctrl+C"
echo ""
npm start
