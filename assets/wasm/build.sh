#!/usr/bin/env sh
set -eu
ROOT="$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)"
CLANG="${CLANG:-clang}"
"$CLANG" --target=wasm32-unknown-unknown -O3 -fno-builtin -nostdlib \
  "$ROOT/assets/wasm/epow-kernel.c" \
  -Wl,--no-entry \
  -Wl,--export=eog_alloc \
  -Wl,--export=eog_mix_memory \
  -Wl,--export=eog_submath \
  -Wl,--export=eog_modular_work \
  -Wl,--export-memory \
  -Wl,--initial-memory=131072 \
  -Wl,--max-memory=268435456 \
  -Wl,--strip-all \
  -o "$ROOT/assets/wasm/epow-kernel.wasm"
cp "$ROOT/assets/wasm/epow-kernel.wasm" "$ROOT/installation/standalone/runtime/assets/wasm/epow-kernel.wasm"
printf 'Built EOG EPoW WebAssembly kernel.\n'
