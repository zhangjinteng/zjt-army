#!/bin/zsh
set -eu
cd "${0:A:h}"
# Keep the existing service name so both launchers see that port 49738 is in use.
label=local.ink-troops.49738
dir="$HOME/Library/Caches/zjt-army-49738"
legacy="$HOME/Library/Caches/ink-troops-49738"
url=http://127.0.0.1:49738/
if [[ ! -f build/ink/assets/main/index.js || ! -f build/ink/lab.js ]]; then
  echo '请先在 zjt-army 目录执行 npm run build。'
  exit 1
fi
mkdir -p "$dir"
cp -R build/ink/. "$dir/"
cp web/battle-config.json "$dir/"
if launchctl list "$label" 2>/dev/null | grep -Fq "\"$legacy\""; then
  for name in flag-compare.html production-compare.html; do
    if [[ -f "$legacy/$name" && ! -e "$dir/$name" ]]; then cp "$legacy/$name" "$dir/"; fi
  done
  launchctl remove "$label"
fi
if ! launchctl list "$label" >/dev/null 2>&1; then
  launchctl submit -l "$label" -- /usr/bin/python3 -m http.server 49738 --bind 127.0.0.1 --directory "$dir"
fi
for i in {1..40}; do
  if curl -fs "${url}battle-config.json" | cmp -s - "$dir/battle-config.json" &&
     curl -fs "${url}assets/main/index.js" | cmp -s - "$dir/assets/main/index.js"; then
    echo "${url}battle.html"
    if [[ ${NO_OPEN:-0} == 0 ]]; then open "${url}battle.html"; fi
    exit 0
  fi
  sleep .15
done
echo '当前 49738 服务与 zjt-army 构建不一致，请检查端口。'
exit 1
