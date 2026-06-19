#!/bin/bash
set -e

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BUILD_DIR="$SCRIPT_DIR/build"
WEB_DIR="$SCRIPT_DIR/web/dist"

mkdir -p "$BUILD_DIR"
mkdir -p "$WEB_DIR"

cd "$BUILD_DIR"

if [ -z "$EMSDK" ]; then
    echo "Error: Emscripten SDK not found. Please install and activate Emscripten first."
    echo "Visit https://emscripten.org/docs/getting_started/downloads.html for instructions."
    exit 1
fi

emcmake cmake .. -DCMAKE_BUILD_TYPE=Release
emmake make -j$(nproc)

cp physics_engine.js "$WEB_DIR/"
cp physics_engine.wasm "$WEB_DIR/"

echo "Build complete! Output files are in $WEB_DIR"
