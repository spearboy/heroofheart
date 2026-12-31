#!/bin/sh
# 유체 계산을 끝날 때까지 이어 부른다: sh tools/fx/go.sh boom flame …
cd "$(dirname "$0")/../.." || exit 1
for n in "$@"; do
  rm -rf "tools/fx/cache/$n"
  while [ ! -f "tools/fx/cache/$n/done" ]; do
    tools/.venv/Scripts/python.exe -u -I tools/fx/sim.py "$n"; r=$?
    [ $r -eq 3 ] || [ -f "tools/fx/cache/$n/done" ] || { echo "$n 실패 $r"; exit 1; }
  done
done
