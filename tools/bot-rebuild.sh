#!/usr/bin/env bash
# 올리다가 자동 생성 파일이 다른 실행의 것과 겹쳤을 때: 겹친 파일을 버리고 최신 main 에서 생성 도구를 다시 돌려 반영해요
#  (bot-push.sh 가 BOT_REBUILD 로 불러요 · 이미 받아 온 origin/main 기준)
#  종료 코드: 0 = 다시 만든 커밋이 준비됨 · 3 = 다시 만들었더니 바뀐 것 없음 · 그 밖 = 실패
set -u
T="${RUNNER_TEMP:-/tmp}"
[ -s "$T/share.json" ] || { echo "::error::다시 만들 자료($T/share.json)가 없어요"; exit 1; }
git reset -q --hard origin/main || exit 1
python3 tools/share-build.py "$T/share.json" || exit 1
python3 tools/pin-thumbs.py "$T/share.json" || echo "지도 핀 사진 건너뜀"
bash "$(dirname "$0")/bot-stage.sh"
exit $?
