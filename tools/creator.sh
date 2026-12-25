#!/bin/bash
cd "$(dirname "$0")/.."
"${CREATOR:-$HOME/Applications/Cocos387/CocosCreator.app/Contents/MacOS/CocosCreator}" --project "$PWD" --build "configPath=$PWD/tools/options.json;platform=web-desktop"
r=$?
[[ $r == 36 || $r == 0 ]]
