#!/usr/bin/env bash
# 봇이 만든 파일(자동 생성 폴더)만 골라 담고 커밋해요 — share-pages.yml 과 bot-rebuild.sh 가 같이 써요
#  종료 코드: 0 = 커밋 만듦 · 3 = 바뀐 것 없음
set -u
git add -A s og c en p blog about sitemap.xml llms.txt index.html data/fx.json
if [ -d images/pins ]; then git add -A images/pins; fi
for L in vi ja zh zh-tw ru fr de es hi th id; do if [ -d "$L" ]; then git add -A "$L"; fi; done
[ -f data/osm.json ] && git add data/osm.json
[ -f data/atm-vn.json ] && git add data/atm-vn.json
if git diff --cached --quiet; then echo "바뀐 것 없음"; rm -f "${RUNNER_TEMP:-/tmp}/changed.txt"; exit 3; fi
git diff --cached --name-only > "${RUNNER_TEMP:-/tmp}/changed.txt"
git config user.name "uncleday-bot"; git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
git commit -q -m "공유 미리보기 자동 갱신"
exit 0
