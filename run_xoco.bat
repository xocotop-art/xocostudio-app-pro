@echo off
TITLE XOCO STUDIO - Launcher
COLOR 0B

echo.
echo  ###################################################
echo  #                                                 #
echo  #             XOCO STUDIO 3D EDITOR               #
echo  #          Iniciando entorno de desarrollo        #
echo  #                                                 #
echo  ###################################################
echo.

cd /d "%~dp0"

:: Verificar si node_modules existe, si no, instalar
if not exist "node_modules\" (
    echo [INFO] No se detecto la carpeta node_modules. Instalando dependencias...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERROR] Error durante la instalacion. Asegurate de tener Node.js instalado.
        pause
        exit /b %errorlevel%
    )
)

echo [INFO] Lanzando el servidor de desarrollo...
echo [INFO] Presiona CTRL+C para detener el editor.
echo.

:: Ejecutar el servidor de desarrollo
call npm run dev

pause
