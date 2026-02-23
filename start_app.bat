@echo off
setlocal
cd /d "%~dp0"

echo [ToDoアプリ起動中...]
echo 実行ポリシーの制限を回避して起動します。

:: PowerShellの実行ポリシーを一時的にBypassしてnpmを実行する
powershell -NoProfile -ExecutionPolicy Bypass -Command "npm run dev"

if %ERRORLEVEL% neq 0 (
    echo.
    echo [エラー] 起動に失敗しました。Node.jsがインストールされているか確認してください。
    pause
)
