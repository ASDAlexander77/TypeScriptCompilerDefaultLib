@rem Builds the default library for Emscripten (wasm32-pc-emscripten) on a Windows host.
@rem scripts/build_emscripten.sh is the same for a Linux host.
@rem
@rem   scripts\build_emscripten.bat [release|debug] [rc|none|own]
@rem
@rem   mode   release | debug      (default: both)
@rem   model  rc | none | own      (default: all three; gc needs the Boehm collector, which has no wasm build)
@rem
@rem Needs:
@rem   TOOL_PATH   the directory holding tslang.exe; defaults to the compiler's release build tree next
@rem               to this repository
@rem   em++, emar  on PATH (emsdk_env.bat), or EMSDK set to the emsdk folder
@rem
@rem Output, into the one default-library tree every target shares:
@rem   __build\defaultlib\lib\wasm32\pc\emscripten\unknown\<mode>\<model>\libTypeScriptDefaultLib.a
@rem   __build\defaultlib\*.d.ts ...  (shared by every target)
@rem
@rem Unlike wasm32-unknown-unknown (scripts\build_wasm.bat), whose C library is its JavaScript host's,
@rem Emscripten has a C and C++ library of its own, so the archive is the whole library as on Linux:
@rem lib.ts, the OS layer lib.linux.ts and the C++ wrappers, built with em++. And the async runtime,
@rem which other targets link from TypeScriptAsyncRuntime: wrappers\async_single_thread.cpp, whose
@rem tasks run on the thread that started them. Built with -pthread: a program linked with
@rem em++ -pthread has threads (Thread.spawn, Worker), one linked without has none. A program linked with em++ (-fwasm-exceptions) or by tslang itself
@rem (--emit=exe) needs nothing else.
@echo off
setlocal

set MODE=%~1
set MM=%~2

if "%MODE%"=="" (
    call "%~f0" release "%MM%" || exit /b 1
    call "%~f0" debug "%MM%" || exit /b 1
    exit /b 0
)
if "%MM%"=="" (
    call "%~f0" %MODE% rc || exit /b 1
    call "%~f0" %MODE% none || exit /b 1
    call "%~f0" %MODE% own || exit /b 1
    exit /b 0
)

set TRIPLE=wasm32-pc-emscripten

if "%MODE%"=="release" (
    set DBG=--opt --opt_level=3
    set CXX_DBG=-O2
) else if "%MODE%"=="debug" (
    set DBG=--di --opt_level=0
    set CXX_DBG=-g -O0
) else (
    echo unknown mode "%MODE%": release or debug
    exit /b 1
)

if "%MM%"=="gc" (
    echo -mm=gc has no wasm build: the Boehm collector is not built for wasm. Use rc, none or own.
    exit /b 1
)
if not "%MM%"=="rc" if not "%MM%"=="none" if not "%MM%"=="own" (
    echo unknown memory model "%MM%": rc, none or own
    exit /b 1
)

set ROOT=%~dp0..
if "%TOOL_PATH%"=="" set TOOL_PATH=%ROOT%\..\TypeScriptCompiler\__build\tslang\windows-msbuild-2026-release\bin
set TSLANG="%TOOL_PATH%\tslang.exe"
if not exist %TSLANG% (
    echo tslang.exe not found in "%TOOL_PATH%": set TOOL_PATH
    exit /b 1
)

set EMXX=em++
set EMAR=emar
where em++ >nul 2>&1
if errorlevel 1 (
    if "%EMSDK%"=="" (
        echo em++ not found: run emsdk_env.bat, or set EMSDK to the emsdk folder
        exit /b 1
    )
    set "EMXX=%EMSDK%\upstream\emscripten\em++.bat"
    set "EMAR=%EMSDK%\upstream\emscripten\emar.bat"
)

set TSC=%TSLANG% -mtriple=%TRIPLE% %DBG% -mm=%MM% --emit=obj --export=none --nowarn --no-default-lib
rem legacy wasm exception handling, as tslang emits it and the libraries tslang and em++ -fwasm-exceptions link
set CXX=-std=c++17 %CXX_DBG% -pthread -fwasm-exceptions -ffunction-sections -fdata-sections

rem The archive's folder, from tslang itself with the flags it compiles with below, composed the
rem way tslang later looks it up (see tslang/include/TypeScript/Defines.h).
set LIB_DIR=
for /f "usebackq delims=" %%d in (`"%TOOL_PATH%\tslang.exe" --print-default-lib-dir=lib -mtriple=%TRIPLE% %DBG% -mm=%MM%`) do set "LIB_DIR=%%d"
if "%LIB_DIR%"=="" (
    echo %TSLANG% cannot name the output folder ^(--print-default-lib-dir^): it predates the per-target layout
    exit /b 1
)
set "LIB_DIR=%LIB_DIR:/=\%"

set OUT=%ROOT%\__build\defaultlib
set OBJ=%ROOT%\__build\obj-emscripten-%MODE%-%MM%
set LIB_OUT=%ROOT%\__build\%LIB_DIR%

echo === emscripten %MODE% %MM%
if exist "%OBJ%" rd /s /q "%OBJ%"
if exist "%LIB_OUT%" rd /s /q "%LIB_OUT%"
md "%OBJ%" "%LIB_OUT%"

%TSC% "%ROOT%\src\lib.linux.ts" -o "%OBJ%\lib.linux.o" || exit /b 1
%TSC% "%ROOT%\src\lib.ts" -o "%OBJ%\lib.o" || exit /b 1

rem -pthread: a program linked with em++ -pthread has threads (thread.cpp: Thread.spawn, Worker); one linked
rem without, or by tslang --emit=exe, has none, and Thread.spawn throws there. http_stub.cpp: no network
for %%f in (io datetime regex thread http_stub memory os process file crypto watch console stop http_server async_single_thread) do (
    call "%EMXX%" %CXX% -c "%ROOT%\src\wrappers\%%f.cpp" -o "%OBJ%\%%f.o" || exit /b 1
)

call "%EMAR%" rcs "%LIB_OUT%\libTypeScriptDefaultLib.a" "%OBJ%\*.o" || exit /b 1

rd /s /q "%OBJ%"

rem the declarations a program compiled against this tree reads (the same for every target), and
rem which compiler built this target's archives, beside the other targets' records
xcopy /E /I /Y /Q "%ROOT%\src" "%OUT%" > nul || exit /b 1
%TSLANG% --version > "%OUT%\COMPILER_VERSION.emscripten.txt" 2>&1
exit /b 0
