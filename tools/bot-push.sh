#!/usr/bin/env bash
# 봇 전용 올리기: 만드는 동안 사람이 먼저 올린 커밋이 있어도 안전하게 합쳐서 올려요 (최대 3번)
#  - 충돌이 index.html 하나이고, 봇은 자동 구간(<!--ud-…-->)만 바꿨다면 → 자동 구간은 봇 값 · 나머지는 먼저 올라온 쪽
#  - 그 밖의 충돌 → 실패로 끝내고 충돌한 파일 이름을 오류 메시지에 적어요
#  - push 가 거절되면 다시 받아서 합친 뒤 다시 시도해요
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
PY=""; for c in python3 python py; do if "$c" -c "import sys" >/dev/null 2>&1; then PY="$c"; break; fi; done
WAIT="${BOT_PUSH_SLEEP:-5}"
for try in 1 2 3; do
  git fetch -q origin main || { echo "::warning::받아 오기 실패 ($try/3)"; sleep $((WAIT * try)); continue; }
  if ! git rebase origin/main >"${RUNNER_TEMP:-/tmp}/rebase.log" 2>&1; then
    files="$(git diff --name-only --diff-filter=U | tr '\n' ' ')"
    if [ "$files" = "index.html " ] && "$PY" "$HERE/bot-resolve.py"; then
      git add index.html && GIT_EDITOR=true git rebase --continue >>"${RUNNER_TEMP:-/tmp}/rebase.log" 2>&1 \
        || { echo "::error::index.html 을 풀었지만 합치기를 마치지 못했어요"; tail -5 "${RUNNER_TEMP:-/tmp}/rebase.log"; git rebase --abort 2>/dev/null; exit 1; }
    else
      echo "::error::올리다가 충돌했어요 · 충돌 파일: ${files:-(알 수 없음)}"
      tail -8 "${RUNNER_TEMP:-/tmp}/rebase.log"
      git rebase --abort 2>/dev/null
      exit 1
    fi
  fi
  if git push -q origin HEAD:main; then echo "올렸어요 ($try/3)"; exit 0; fi
  echo "::warning::push 가 거절됐어요 ($try/3) · 다시 받아서 합쳐 볼게요"; sleep $((WAIT * try))
done
echo "::error::3번 시도했지만 올리지 못했어요"
exit 1
