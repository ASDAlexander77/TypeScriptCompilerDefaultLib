#!/bin/bash
# Builds the default library for Emscripten (wasm32-pc-emscripten) on a Linux host:
# scripts/build_emscripten.bat's counterpart, which explains what is in it (the whole library, the
# C++ wrappers built with em++ -pthread, and an async runtime whose tasks stay on their thread).
#
#   scripts/build_emscripten.sh [release|debug] [rc|none|own]   (default: every one)
#
# TOOL_PATH:  the directory holding tslang (default: ../TypeScriptCompiler/__build/tslang/ninja/release/bin)
# em++, emar: on PATH (source emsdk_env.sh), or EMSDK set to the emsdk folder
#
# Output: __build/defaultlib/lib/wasm32/pc/emscripten/unknown/<mode>/<model>/libTypeScriptDefaultLib.a

ROOT=$(cd "$(dirname "$0")/.." && pwd)
MODES=${1:-"release debug"}
MODELS=${2:-"rc none own"}
TRIPLE=wasm32-pc-emscripten

TOOL_PATH=${TOOL_PATH:-$ROOT/../TypeScriptCompiler/__build/tslang/ninja/release/bin}
TSLANG=$TOOL_PATH/tslang

if [ ! -x "$TSLANG" ] ; then
	echo "tslang not found in $TOOL_PATH: set TOOL_PATH"
	exit 1
fi

EMXX=em++
EMAR=emar
if ! command -v em++ > /dev/null ; then
	if [ -z "$EMSDK" ] ; then
		echo "em++ not found: source emsdk_env.sh, or set EMSDK to the emsdk folder"
		exit 1
	fi
	EMXX=$EMSDK/upstream/emscripten/em++
	EMAR=$EMSDK/upstream/emscripten/emar
fi

for MODE in $MODES ; do
	case "$MODE" in
		release) DBG="--opt --opt_level=3" ; CXX_DBG="-O2" ;;
		debug) DBG="--di --opt_level=0" ; CXX_DBG="-g -O0" ;;
		*) echo "unknown mode \"$MODE\": release or debug" ; exit 1 ;;
	esac
	for MM in $MODELS ; do
		case "$MM" in
			rc|none|own) ;;
			gc) echo "-mm=gc has no wasm build: the Boehm collector is not built for wasm. Use rc, none or own." ; exit 1 ;;
			*) echo "unknown memory model \"$MM\": rc, none or own" ; exit 1 ;;
		esac

		echo "=== emscripten $MODE $MM"
		# the archive's folder, from tslang itself with the flags it compiles with below
		LIB_DIR=$("$TSLANG" --print-default-lib-dir=lib -mtriple=$TRIPLE $DBG -mm=$MM)
		if [ -z "$LIB_DIR" ] ; then
			echo "$TSLANG cannot name the output folder (--print-default-lib-dir): it predates the per-target layout"
			exit 1
		fi

		OBJ=$ROOT/__build/obj-emscripten-$MODE-$MM
		LIB_OUT=$ROOT/__build/$LIB_DIR
		rm -rf "$OBJ" "$LIB_OUT"
		mkdir -p "$OBJ" "$LIB_OUT"

		TSC="$TSLANG -mtriple=$TRIPLE $DBG -mm=$MM --emit=obj --export=none --nowarn --no-default-lib"
		$TSC "$ROOT/src/lib.linux.ts" -o "$OBJ/lib.linux.o" || exit 1
		$TSC "$ROOT/src/lib.ts" -o "$OBJ/lib.o" || exit 1

		# legacy wasm exception handling, as tslang emits it and the libraries tslang and em++ -fwasm-exceptions link;
		# -pthread: a program linked with em++ -pthread has threads (thread.cpp: Thread.spawn, Worker); one linked
		# without, or by tslang --emit=exe, has none, and Thread.spawn throws there. http_stub.cpp: no network
		for f in io datetime regex thread http_stub memory os process file crypto watch console stop http_server async_single_thread ; do
			"$EMXX" -std=c++17 $CXX_DBG -pthread -fwasm-exceptions -ffunction-sections -fdata-sections \
				-c "$ROOT/src/wrappers/$f.cpp" -o "$OBJ/$f.o" || exit 1
		done

		"$EMAR" rcs "$LIB_OUT/libTypeScriptDefaultLib.a" "$OBJ"/*.o || exit 1
		rm -rf "$OBJ"
	done
done

"$TSLANG" --version > "$ROOT/__build/defaultlib/COMPILER_VERSION.emscripten.txt" 2>&1

# the declarations a program compiled against this tree reads (the same for every target)
mkdir -p "$ROOT/__build/defaultlib"
cp -r "$ROOT/src/"* "$ROOT/__build/defaultlib/"
