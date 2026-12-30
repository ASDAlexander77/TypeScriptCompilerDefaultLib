# Runs every test in .\tests, release and debug, compiled and under the JIT.
#   .\tests.ps1              the compiler's default memory model (gc)
#   .\tests.ps1 -Model rc    -mm=rc, against the default library built for it; also $Env:TSLANG_MM
# A test whose first line starts with "// gc only" is skipped under any other model, and one whose
# first line starts with "// not own" under -mm=own, and one whose first line starts with "// not rc"
# under -mm=rc. One whose first line starts with "// linux only"
# is skipped here, under every model, and runs in tests.sh.
# One whose first line starts with "// websocket server" talks to scripts\websocket_test_server.py, which
# this starts; without Python it is skipped.
#   .\tests.ps1 -Jobs 4      how many tests run at the same time (default: one per hardware thread, at
#                            most 12); also $Env:TSLANG_TEST_JOBS. 1 runs them one after another.
#Requires -Version 7.0
param([string]$Model = $Env:TSLANG_MM, [int]$Jobs = $Env:TSLANG_TEST_JOBS)

if ($Jobs -lt 1) {
    $Jobs = [math]::Min([Environment]::ProcessorCount, 12)
}

# The library paths the environment gives when the script starts. One it does not give is worked
# out again for each pass, release or debug: set once by the first pass, it made every later one
# link the release libraries, which a debug default library does not link with (LNK2038).
# They count only with $Env:TOOL_PATH, as CI gives them: without it the compiler comes from the
# sibling build tree, and a machine-wide path (say a release-only install) would put its release
# runtime into the debug pass (LNK2038 again), so each pass takes its own from that tree.
$GivenGcLibPath = if ($Env:TOOL_PATH) { $Env:GC_LIB_PATH }
$GivenLlvmLibPath = if ($Env:TOOL_PATH) { $Env:LLVM_LIB_PATH }
$GivenTslangLibPath = if ($Env:TOOL_PATH) { $Env:TSLANG_LIB_PATH }

function Test([string]$config, [string]$mode, [string]$fileName) {
    $BUILD = "debug"
    $BUILD1 = "Debug"
    $VER = "-2026"
    $ARCH = "x64"
    $DBG = "--di --opt_level=0"
    $OPTIONS = "--nowarn"
    if ($Model) {
        $OPTIONS += " -mm=$Model"
    }
    $TOOL = "tslang"

    $test = $fileName
    if ($config -eq "release") {
        $BUILD = "release"
        $BUILD1 = "release"
        $DBG = ""
        $OPTIONS += " --opt --opt_level=3"
    }

    $SRC = "."
    $OUTPUT = "."

    if ($null -eq $Env:TOOL_PATH) {
        $BUILD_PATH = "..\TypeScriptCompiler\__build"
        #$TOOL_PATH="..\TypeScriptCompiler\__build\$TOOL\windows-msbuild$VER-$BUILD\bin"
        $TOOL_PATH = "..\TypeScriptCompiler\__build\$TOOL\windows-msbuild$VER-release\bin"
        $DEFAULTLIB_BUILD_PATH = "..\TypeScriptCompilerDefaultLib\__build"
    }
    else {
        $TOOL_PATH = $Env:TOOL_PATH
        $BUILD_PATH = $TOOL_PATH
        # Compiled default lib is staged under .\__build\defaultlib\{dll,lib}\<target>\<mode>\<model>
        # relative to the DefaultLib repo root (the tests working directory).
        $DEFAULTLIB_BUILD_PATH = ".\__build"
    }

    $Env:GC_LIB_PATH = if ($GivenGcLibPath) { $GivenGcLibPath } else { "$BUILD_PATH\gc\msbuild\$ARCH\$BUILD\$BUILD1" }
    $Env:LLVM_LIB_PATH = if ($GivenLlvmLibPath) { $GivenLlvmLibPath } else { "$BUILD_PATH\llvm\msbuild\$ARCH\$BUILD\$BUILD1\lib" }
    $Env:TSLANG_LIB_PATH = if ($GivenTslangLibPath) { $GivenTslangLibPath } else { "$BUILD_PATH\$TOOL\windows-msbuild$VER-$BUILD\lib" }
    if ($null -eq $Env:DEFAULT_LIB_PAT) {
        $Env:DEFAULT_LIB_PATH = "$DEFAULTLIB_BUILD_PATH"
    }

    $DBG_ARGS = [string[]]$(if ($DBG -ne "") { $DBG -split " " } else { @() })
    $OPTIONS_ARGS = [string[]]$(if ($OPTIONS -ne "") { $OPTIONS -split " " } else { @() })

    $isX86 = ($Env:TSLANG_ARCH -eq "x86")

    # tests\<name>.stdin, when there is one, is the test's standard input (console.readLine).
    $stdinFile = "$SRC\tests\$test.stdin"
    $stdinText = if (Test-Path $stdinFile) { Get-Content -Raw $stdinFile } else { $null }

    if ($isX86) {
        # x86 mode hardcodes the sibling ..\TypeScriptCompiler layout for GC_LIB_PATH_X86 and
        # TSLANG_LIB_PATH_X86 below, unlike the x64 path above: it ignores $Env:TOOL_PATH (and
        # the $BUILD_PATH/$TOOL_PATH it would otherwise redirect) entirely, so a custom TOOL_PATH
        # has no effect on which x86 gc/runtime libraries a x86 test run links against.
        # 32-bit exes link statically; --shared-libs=...TypeScriptRuntime.dll below is an x64
        # JIT-only DLL (tslang.cpp's clSharedLibs, read only by --emit=jit in jit.cpp) that
        # --emit=exe never consumes, so it is dropped here rather than passed and ignored.
        # --gc-lib-path/--tslang-lib-path/--default-lib-path are passed explicitly (not left to
        # the $Env: defaults set above) so a value already sitting in the environment for this
        # session can't leak into the x86 build; the compiler appends "x86" to the first two
        # itself, and computes the x86 default-lib subdirectory under the same base path used
        # for x64 (see getDefaultLibSubDir). --default-lib-path here is deliberate isolation,
        # not a behavior change: it is the same $DEFAULTLIB_BUILD_PATH the $Env:DEFAULT_LIB_PATH
        # default above already carries, so this only stops that env var (guarded by the
        # `$Env:DEFAULT_LIB_PAT` typo elsewhere in this function, never fixed here) from being
        # the sole thing standing between an x86 run and a stale x64 value.
        $GC_LIB_PATH_X86 = "..\TypeScriptCompiler\3rdParty\gc\x64\$BUILD\lib"
        $TSLANG_LIB_PATH_X86 = "..\TypeScriptCompiler\__build\tslang-runtime\$BUILD"
        $ARCH_ARGS = @("-mtriple=i686-pc-windows-msvc", "--gc-lib-path=$GC_LIB_PATH_X86", "--tslang-lib-path=$TSLANG_LIB_PATH_X86", "--default-lib-path=$DEFAULTLIB_BUILD_PATH")
    }

    if ($mode -eq "compile") {
        if ($isX86) {
            $compile_error_output = ($compile_output = & $TOOL_PATH\$TOOL.exe @DBG_ARGS @OPTIONS_ARGS @ARCH_ARGS --emit=exe $SRC\tests\$test.ts) 2>&1
        }
        else {
            $compile_error_output = ($compile_output = & $TOOL_PATH\$TOOL.exe @DBG_ARGS @OPTIONS_ARGS --shared-libs=$TOOL_PATH\TypeScriptRuntime.dll --emit=exe $SRC\tests\$test.ts) 2>&1
        }

        $compile_code = $LASTEXITCODE

        if ($compile_code -ne 0) {
            Write-Host "Compile Error" -ForegroundColor Red
            Write-Host "Output: $compile_output" 
            return $false
        }

        if ($null -ne $stdinText) {
            $run_error_output = ($run_output = $stdinText | & $SRC\tests\$test.exe) 2>&1
        }
        else {
            $run_error_output = ($run_output = & $SRC\tests\$test.exe) 2>&1
        }

        $run_code = $LASTEXITCODE

        Get-ChildItem $SRC\tests\$test.* -Exclude *.ts, *.stdin | Remove-Item
    }

    if ($mode -eq "jit") {
        if ($null -ne $stdinText) {
            $run_error_output = ($run_output = $stdinText | & $TOOL_PATH\$TOOL.exe @DBG_ARGS @OPTIONS_ARGS --shared-libs=$TOOL_PATH\TypeScriptRuntime.dll --emit=jit $SRC\tests\$test.ts) 2>&1
        }
        else {
            $run_error_output = ($run_output = & $TOOL_PATH\$TOOL.exe @DBG_ARGS @OPTIONS_ARGS --shared-libs=$TOOL_PATH\TypeScriptRuntime.dll --emit=jit $SRC\tests\$test.ts) 2>&1
        }

        $run_code = $LASTEXITCODE
    }

    if (($run_error_output | Where-Object { $_.GetType().fullname.Contains("ErrorRecord") } | Measure-Object).Count -gt 0) {
        return $false
    }

    if (($run_output -join "`n") -notmatch "ALL DONE") {
        Write-Host "Run Error (no 'ALL DONE' marker)" -ForegroundColor Red
        Write-Host "Output: $run_output"
        return $false
    }

    return $true
}

# A test that needs the collector says so on its first line ("// gc only: WeakRef ..."): under
# rc, none or own the compiler rejects the collector's API, so it cannot pass there.
function Test-GcOnly([string]$path) {
    return (Get-Content $path -TotalCount 1) -match '^// gc only'
}

# A test of what -mm=own refuses by design says so on its first line ("// not own: ..."), e.g. a
# Map of `any`: under own an object goes into a Map or Set as Shared<T>.
function Test-NotOwn([string]$path) {
    return (Get-Content $path -TotalCount 1) -match '^// not own'
}

# A test of what -mm=rc does not have says so on its first line ("// not rc: ..."), e.g. WeakRef,
# which the compiler gives under gc, own and none.
function Test-NotRc([string]$path) {
    return (Get-Content $path -TotalCount 1) -match '^// not rc'
}

# A test that calls what only Linux provides says so on its first line ("// linux only: ...").
function Test-LinuxOnly([string]$path) {
    return (Get-Content $path -TotalCount 1) -match '^// linux only'
}

# A test that needs scripts\websocket_test_server.py says so on its first line ("// websocket server: ...").
function Test-WebSocketServer([string]$path) {
    return (Get-Content $path -TotalCount 1) -match '^// (windows only, )?websocket server'
}

# Starts that server and gives its process, or nothing when it did not start (no Python). Where it listens goes
# to the tests as $Env:TSLANG_TEST_WEBSOCKET.
function Start-WebSocketServer {
    $Env:TSLANG_TEST_WEBSOCKET = $null
    $python = Get-Command python, python3 -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if (-not $python) { return }

    $portFile = Join-Path ([System.IO.Path]::GetTempPath()) ("tslang-websocket-" + [System.Guid]::NewGuid().ToString("N"))
    $server = Start-Process -FilePath $python.Source -PassThru -NoNewWindow `
        -ArgumentList "`"$PSScriptRoot\scripts\websocket_test_server.py`"", "`"$portFile`""
    for ($i = 0; $i -lt 100 -and -not $server.HasExited -and -not (Test-Path $portFile); $i++) {
        Start-Sleep -Milliseconds 100
    }

    if (-not (Test-Path $portFile)) {
        if (-not $server.HasExited) { $server.Kill($true) }
        return
    }

    $Env:TSLANG_TEST_WEBSOCKET = "ws://127.0.0.1:$((Get-Content -Raw $portFile).Trim())"
    Remove-Item $portFile
    return $server
}

# Why a test does not run in this run of the script, or nothing when it does.
function Get-SkipReason([string]$path) {
    if ($Model -and $Model -ne "gc" -and (Test-GcOnly $path)) { return "gc only" }
    if ($Model -eq "own" -and (Test-NotOwn $path)) { return "not own" }
    if ($Model -eq "rc" -and (Test-NotRc $path)) { return "not rc" }
    if (Test-LinuxOnly $path) { return "linux only" }
    if (-not $Env:TSLANG_TEST_WEBSOCKET -and (Test-WebSocketServer $path)) { return "no websocket server: needs Python" }
}

function Tests([string]$config, [string]$mode) {
    Write-Host "Testing... $config, $mode, $Jobs at a time"

    $count = (Get-ChildItem ".\tests" -Filter *.ts | Measure-Object).Count

    $done = 0
    $success = 0
    $skipped = 0
    $failedTests = @()

    $toRun = @(foreach ($file in Get-ChildItem ".\tests" -Filter *.ts) {
        $reason = Get-SkipReason $file.FullName
        if ($reason) {
            $done++
            $skipped++
            Write-Host "$done/$count $("$($file.Name) ".PadRight(40, '.'))  " -NoNewline
            Write-Host "Skipped   ($reason)" -ForegroundColor Yellow
            continue
        }

        $file
    })

    # Each test has files of its own (tests\<name>.*), so those of one pass run side by side. The passes do
    # not: release and debug write the same tests\<name>.exe and take different library paths from the
    # environment, which the whole process shares, and fs.ts works in one folder, __fs_test.
    # A runspace has none of this script's functions and variables, so they are handed over.
    $testBody = ${function:Test}.ToString()
    $toRun | ForEach-Object -ThrottleLimit $Jobs -Parallel {
        ${function:Test} = $using:testBody
        $Model = $using:Model
        $GivenGcLibPath = $using:GivenGcLibPath
        $GivenLlvmLibPath = $using:GivenLlvmLibPath
        $GivenTslangLibPath = $using:GivenTslangLibPath

        $name = $_.BaseName
        $watch = [Diagnostics.Stopwatch]::StartNew()
        # 6>&1: what Test says of a failure is printed with the test's own line, not between others'
        $output = @(try { Test $using:config $using:mode $name 6>&1 } catch { "$_" })
        [pscustomobject]@{
            Name = $_.Name
            Passed = $output.Count -gt 0 -and $output[-1] -is [bool] -and $output[-1]
            Messages = @($output | Where-Object { $_ -isnot [bool] })
            Seconds = $watch.Elapsed.TotalSeconds
        }
    } | ForEach-Object {
        $done++
        Write-Host "$done/$count $("$($_.Name) ".PadRight(40, '.'))  " -NoNewline
        if ($_.Passed) {
            $success++
            Write-Host "Passed    " -ForegroundColor Green -NoNewline
        }
        else {
            $failedTests += $_.Name
            Write-Host "Failed    " -ForegroundColor Red -NoNewline
        }

        Write-Host "$($_.Seconds.ToString("0.00")) sec"
        $_.Messages | ForEach-Object { Write-Host "    $_" -ForegroundColor Red }
    }

    Get-ChildItem -Path $SRC\tests -Include *.pdb, *.ilk, *.exe | Remove-Item

    Write-Host "Finished $config, $mode : $success/$count passed, $skipped skipped"

    return $failedTests
}

$allFailedTests = @()

if ($Model) {
    Write-Host "Memory model: $Model"
}

# what a program is compiled against has the signatures lib.ts compiles to (one memory model is enough:
# the signatures do not depend on it)
pwsh -NoProfile -File "$PSScriptRoot\scripts\check_declarations.ps1"
if ($LASTEXITCODE -ne 0) {
    $allFailedTests += "declarations: scripts\check_declarations.ps1"
}

# TSLANG_TEST_CONFIG=release (or debug): that half alone, as the compiler's pull requests run it
$configs = if ($Env:TSLANG_TEST_CONFIG) { @($Env:TSLANG_TEST_CONFIG) } else { @("release", "debug") }
$modes = @("compile", "jit")
if ($Env:TSLANG_ARCH -eq "x86") {
    # The JIT (jit.cpp) refuses x86 targets by design; only the compile passes apply.
    Write-Host "jit is host-only; skipped for x86" -ForegroundColor Yellow
    $modes = @("compile")
}

$webSocketServer = Start-WebSocketServer
try {
    foreach ($config in $configs) {
        foreach ($mode in $modes) {
            $allFailedTests += Tests $config $mode | ForEach-Object { "$config/${mode}: $_" }
        }
    }
}
finally {
    # the whole tree: `python` may be a launcher that starts the real one
    if ($webSocketServer -and -not $webSocketServer.HasExited) { $webSocketServer.Kill($true) }
}

if ($allFailedTests.Count -gt 0) {
    Write-Host "Done. $($allFailedTests.Count) test(s) failed:" -ForegroundColor Red
    $allFailedTests | ForEach-Object { Write-Host "  - $_" -ForegroundColor Red }
    exit 1
}

Write-Host "Done. All tests passed." -ForegroundColor Green
exit 0