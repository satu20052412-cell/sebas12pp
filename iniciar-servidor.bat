@echo off
REM Servidor local del portafolio (necesario para cargar los .glb y usar la camara en localhost)
cd /d "%~dp0"
start "" http://localhost:8000/index.html
py -m http.server 8000 2>nul || python -m http.server 8000
