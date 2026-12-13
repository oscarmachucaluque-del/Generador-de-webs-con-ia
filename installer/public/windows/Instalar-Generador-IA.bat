@echo off
setlocal
title Instalador del Generador de Webs con IA
set "REPO_URL=https://github.com/oscarmachucaluque-del/Generador-de-webs-con-ia.git"
set "DIR=%USERPROFILE%\Generador-de-webs-con-ia"

echo.
echo  ============================================
echo   Instalador del Generador de Webs con IA
echo  ============================================
echo.

where git >nul 2>nul
if errorlevel 1 (
  echo  [ERROR] Necesitas Git. Descargalo en:
  echo  https://git-scm.com/download/win
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo  [ERROR] Necesitas Node.js 18 o superior. Descargalo en:
  echo  https://nodejs.org
  pause
  exit /b 1
)

if not exist "%DIR%\.git" (
  echo  [1/3] Descargando el proyecto...
  git clone --depth 1 "%REPO_URL%" "%DIR%"
  if errorlevel 1 (
    echo  [ERROR] No se pudo descargar el proyecto.
    echo  Si el repositorio es privado, inicia sesion primero con: gh auth login
    pause
    exit /b 1
  )
) else (
  echo  [1/3] El proyecto ya estaba descargado, actualizando...
  cd /d "%DIR%"
  git pull
)

cd /d "%DIR%"
echo  [2/3] Instalando dependencias...
call npm install --no-audit --no-fund
if errorlevel 1 (
  echo  [ERROR] Fallo la instalacion de dependencias.
  pause
  exit /b 1
)

echo  [3/3] Arrancando el servidor...
start "" cmd /c "timeout /t 4 /nobreak >nul & start http://localhost:3000"
echo.
echo  Listo. El generador esta en http://localhost:3000
echo  Deja esta ventana abierta mientras lo uses. Para pararlo, cierra la ventana.
echo.
call npm start
