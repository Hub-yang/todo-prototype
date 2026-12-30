#!/bin/sh
# 从仓库根目录运行。每轮使用新的 OUT，防止上一轮结果掩盖中断或失败。
set -eu
suite=.docs/reviews/release-tests
: "${PW_ROOT:?需要独立的 Playwright 安装目录}" "${PORT:?需要本机预览端口}" "${OUT:?需要本轮证据目录}"
test -f "$OUT/dist/index.html"
mkdir "$OUT/started"
engines="chromium firefox webkit"
test_one() {
  log="$OUT/$1-$2.log"
  if node "$suite/$2.mjs" "$1" >"$log" 2>&1
  then echo "通过 $1/$2"
  else echo "失败 $1/$2，见 $log"; touch "$OUT/started/$1-$2.failed"
  fi
}
long_jobs=""
cases_jobs=""
for browser in $engines; do
  test_one "$browser" soak &
  long_jobs="$long_jobs $!"
  (
    for name in control teaching flows lab lifecycle limits environment screens interaction motion boundaries images export-detail rapid input navigation stack first-paint overviews
    do test_one "$browser" "$name"
    done
  ) &
  cases_jobs="$cases_jobs $!"
done
for job in $cases_jobs; do wait "$job"; done
# 计时和截图分开，三个内核串行计时。
for browser in $engines; do test_one "$browser" performance; done
for job in $long_jobs; do wait "$job"; done
node "$suite/summary.mjs"
test -z "$(ls -A "$OUT/started")"
