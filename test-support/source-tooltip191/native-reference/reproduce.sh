#!/bin/sh
set -eu
python3 /private/tmp/tooltip191-native-review/generate.py
/usr/bin/clang++ -std=c++20 -O0 /private/tmp/tooltip191-native-review/probe.cpp -o /private/tmp/tooltip191-native-review/probe-ios
/private/tmp/tooltip191-native-review/probe-ios > /private/tmp/tooltip191-native-review/results-ios.json
/usr/bin/clang++ -std=c++20 -O0 -DRN_FLOAT_ANDROID /private/tmp/tooltip191-native-review/probe.cpp -o /private/tmp/tooltip191-native-review/probe-android
/private/tmp/tooltip191-native-review/probe-android > /private/tmp/tooltip191-native-review/results-android.json
node /private/tmp/tooltip191-native-review/compare.cjs > /private/tmp/tooltip191-native-review/comparison-console.txt
/usr/bin/clang++ --version > /private/tmp/tooltip191-native-review/compiler.txt
