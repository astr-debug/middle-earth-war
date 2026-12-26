#!/usr/bin/env bash
# Выкладка на сайт: сборка → автотесты → коммит → отправка в main.
# Пример: tools/deploy.sh "Короткое описание изменений"
set -euo pipefail
cd "$(dirname "$0")/.."
msg="${1:?Нужно описание изменений}"
python3 tools/build.py
python3 tests/run_tests.py
git add -A
git -c user.name=astr-debug -c user.email=astr-debug@users.noreply.github.com commit -q -m "$msg"
git -c push.negotiate=true push -q origin main
git log --oneline -1
