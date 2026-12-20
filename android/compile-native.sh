#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
cmake -S native -B build/arm64 -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DCMAKE_TOOLCHAIN_FILE="$ANDROID_NDK_HOME/build/cmake/android.toolchain.cmake" \
  -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-28 -DANDROID_STL=c++_static \
  -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON -DLLAMA_DIR="$LLAMA_DIR"
cmake --build build/arm64 --target lattice -j "${JOBS:-2}"
