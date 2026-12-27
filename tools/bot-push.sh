#!/usr/bin/env bash
# 봇 전용 올리기: 만드는 동안 다른 커밋이 먼저 올라가 있어도 안전하게 합쳐서 올려요 (최대 3번)
#  - 충돌이 index.html 하나이고, 봇은 자동 구간(<!--ud-…-->)만 바꿨다면 → 자동 구간은 봇 값 · 나머지는 먼저 올라온 쪽
#  - 충돌 파일이 모두 자동 생성 파일(s/ og/ c/ en/ p/ blog/ about/ 언어 폴더 · sitemap.xml · llms.txt · data/ 자료 · images/pins/ · index.html)이고
#    BOT_REBUILD(다시 만드는 명령)가 있으면 → 겹친 파일을 버리고 최신 main 에서 생성 도구를 다시 돌려 반영 (사람이 올린 것은 그대로 두고 봇 파일만 새로 만듦)
#  - 사람이 고친 파일이 겹치면 → 사람 쪽이 우선이라 자동으로 안 풀고 실패로 끝내요 (어느 파일인지 한 줄로 적어요)
#  - push 가 거절되면 다시 받아서 합친 뒤 다시 시도해요
set -u
HERE="$(cd "$(dirname "$0")" && pwd)"
PY=""; for c in python3 python py; do if "$c" -c "import sys" >/dev/null 2>&1; then PY="$c"; break; fi; done
WAIT="${BOT_PUSH_SLEEP:-5}"
LOG="${RUNNER_TEMP:-/tmp}/rebase.log"
GEN_RE='^(s|og|c|en|p|blog|about|vi|ja|zh|zh-tw|ru|fr|de|es|hi|th|id)/|^(sitemap\.xml|llms\.txt|index\.html|data/fx\.json|data/osm\.json|data/atm-vn\.json)$|^images/pins/'
LAST=""
fail() {   # 한 줄 요약 + 실행 요약 화면에도 남겨요
  echo "::error::$1"
  [ -n "${GITHUB_STEP_SUMMARY:-}" ] && printf '### 올리기 실패\n%s\n' "$1" >> "$GITHUB_STEP_SUMMARY"
  exit 1
}
for try in 1 2 3; do
  git fetch -q origin main || { LAST="받아 오기 실패"; echo "::warning::받아 오기 실패 ($try/3)"; sleep $((WAIT * try)); continue; }
  if ! git rebase origin/main >"$LOG" 2>&1; then
    files="$(git diff --name-only --diff-filter=U | tr '\n' ' ')"
    if [ "$files" = "index.html " ] && "$PY" "$HERE/bot-resolve.py"; then
      git add index.html && GIT_EDITOR=true git rebase --continue >>"$LOG" 2>&1 \
        || { tail -5 "$LOG"; git rebase --abort 2>/dev/null; fail "index.html 자동 구간은 풀었지만 합치기를 마치지 못했어요"; }
    else
      git rebase --abort 2>/dev/null
      human=""; gen=""; ng=0
      for f in $files; do if printf '%s' "$f" | grep -Eq "$GEN_RE"; then gen="$gen$f "; ng=$((ng + 1)); else human="$human$f "; fi; done
      if [ -n "$human" ]; then
        tail -8 "$LOG"
        fail "올리다가 충돌했어요 · 사람이 고친 파일이 겹쳐서 자동으로 풀지 않았어요 (사람 쪽 우선): ${human}"
      fi
      if [ -z "${BOT_REBUILD:-}" ]; then
        tail -8 "$LOG"
        fail "올리다가 충돌했어요 · 자동 생성 파일 ${ng}개 (${gen:-알 수 없음}) · 다시 만드는 명령(BOT_REBUILD)이 없어 멈췄어요"
      fi
      LAST="자동 생성 파일 ${ng}개 충돌 (예: $(printf '%s' "$gen" | cut -d' ' -f1-3)) · 다른 실행이 먼저 올린 것과 겹침"
      echo "::warning::$LAST → 겹친 파일을 버리고 최신 main 에서 다시 만들어요 ($try/3)"
      bash -c "$BOT_REBUILD"; rc=$?
      if [ "$rc" -eq 3 ]; then echo "다시 만들었더니 올릴 것이 없어요 (최신 main 과 같아요)"; exit 0; fi
      if [ "$rc" -ne 0 ]; then LAST="$LAST · 다시 만들기 실패 (코드 $rc)"; echo "::warning::$LAST"; sleep $((WAIT * try)); continue; fi
    fi
  fi
  if git push -q origin HEAD:main; then echo "올렸어요 ($try/3)"; exit 0; fi
  LAST="${LAST:+$LAST · }push 거절"
  echo "::warning::push 가 거절됐어요 ($try/3) · 다시 받아서 합쳐 볼게요"; sleep $((WAIT * try))
done
fail "3번 시도했지만 올리지 못했어요 · 마지막 이유: ${LAST:-알 수 없음}"
