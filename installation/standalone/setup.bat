@echo off
setlocal EnableExtensions DisableDelayedExpansion
set "SCRIPT_DIR=%~dp0"
set "BASH_EXE="

if exist "%ProgramFiles%\Git\bin\bash.exe" set "BASH_EXE=%ProgramFiles%\Git\bin\bash.exe"
if not defined BASH_EXE if defined ProgramFiles(x86) if exist "%ProgramFiles(x86)%\Git\bin\bash.exe" set "BASH_EXE=%ProgramFiles(x86)%\Git\bin\bash.exe"
if not defined BASH_EXE if defined LOCALAPPDATA if exist "%LOCALAPPDATA%\Programs\Git\bin\bash.exe" set "BASH_EXE=%LOCALAPPDATA%\Programs\Git\bin\bash.exe"
if not defined BASH_EXE for /f "delims=" %%B in ('where bash.exe 2^>nul') do if not defined BASH_EXE set "BASH_EXE=%%B"

if not defined BASH_EXE (
  echo.
  echo Eye of God standalone setup requires Git for Windows ^(Git Bash^).
  echo Install it from https://git-scm.com/download/win, reopen Command Prompt,
  echo and run setup.bat again.
  echo.
  exit /b 2
)

if not exist "%SCRIPT_DIR%install.sh" (
  echo ERROR: install.sh was not found beside setup.bat.
  exit /b 2
)

if not "%~1"=="" goto :run_args

echo.
echo Eye of God standalone installer
echo.
set /p "SITE_ROOT=Existing website document root (for example C:\inetpub\wwwroot): "
if not defined SITE_ROOT goto :missing_site_root
set /p "BASE_PATH=Public URL prefix (press Enter for /): "
if not defined BASE_PATH set "BASE_PATH=/"
"%BASH_EXE%" "%SCRIPT_DIR%install.sh" --site-root "%SITE_ROOT%" --base-path "%BASE_PATH%"
exit /b %ERRORLEVEL%

:missing_site_root
echo ERROR: A site root is required.
exit /b 2

:run_args
"%BASH_EXE%" "%SCRIPT_DIR%install.sh" %*
exit /b %ERRORLEVEL%
