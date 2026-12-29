@echo off
setlocal
title Install the gold trading bot (demo only)
rem Copies GoldH1Breakout.mq5 into every MetaTrader 5 found for this user and compiles it.
rem It does not place trades, change MT5 settings, use the internet or need admin rights.

set "SRC="
for /f "delims=" %%F in ('dir /b /a-d /o-d "%~dp0GoldH1Breakout*.mq5" 2^>nul') do if not defined SRC set "SRC=%~dp0%%F"
if not defined SRC (
  echo I cannot find GoldH1Breakout.mq5.
  echo Put it in the same folder as this installer, then run this again.
  goto end
)

set "BASE=%APPDATA%\MetaQuotes\Terminal"
set FOUND=0
set GOOD=0
for /d %%D in ("%BASE%\*") do if exist "%%D\MQL5\Experts" call :install "%%D"

echo.
if %FOUND%==0 (
  echo MetaTrader 5 was not found. Install it, open it once, close it, then run this again.
  goto end
)
if %GOOD%==0 (
  echo The bot was copied but NOT compiled. Send Claude a screenshot of this window.
  goto end
)
echo DONE. Now in MetaTrader 5:
echo   1. Log in to a DEMO account with about $10,000.
echo   2. Open a GOLD chart. Press Ctrl+N, right-click Expert Advisors, click Refresh.
echo   3. Drag GoldH1Breakout onto the chart, tick Allow Algo Trading, press OK.
echo   4. Click Algo Trading at the top so it turns green.

:end
echo.
pause
exit /b

:install
set /a FOUND+=1
set "DATA=%~1"
set "BOT=%~1\MQL5\Experts\GoldH1Breakout"
set "APP="
echo.
echo Found MetaTrader 5 data in:
echo   %DATA%
copy /y "%SRC%" "%BOT%.mq5" >nul
if errorlevel 1 (
  echo   Could not copy the bot there.
  exit /b
)
if exist "%BOT%.ex5" del "%BOT%.ex5"
if exist "%DATA%\origin.txt" for /f "delims=" %%P in ('type "%DATA%\origin.txt"') do if not defined APP set "APP=%%P"
set "EDITOR=%APP%\metaeditor64.exe"
if not exist "%EDITOR%" set "EDITOR=%ProgramFiles%\MetaTrader 5\metaeditor64.exe"
if not exist "%EDITOR%" (
  echo   Copied, but MetaEditor was not found. Open the file in MT5 and press F7.
  exit /b
)
echo   Compiling...
"%EDITOR%" /compile:"%BOT%.mq5" /log:"%BOT%.log"
if exist "%BOT%.ex5" (
  set /a GOOD+=1
  echo   Compiled. The bot is ready.
) else (
  echo   Compile failed. The reason:
  if exist "%BOT%.log" type "%BOT%.log"
)
exit /b
