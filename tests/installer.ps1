# Compile just the real finish controls against a no-op Install section.
$ErrorActionPreference = 'Stop'
$nsis = (Get-ChildItem -LiteralPath 'src-tauri/target/.tauri' -Directory -Filter 'NSIS-3.*' | Sort-Object Name -Descending | Select-Object -First 1).FullName
if (!$nsis) { throw 'Build the installer before testing its controls' }
$path = Join-Path (Resolve-Path 'src-tauri/target') ("finish-test-" + [guid]::NewGuid() + ".exe")
Add-Type -TypeDefinition @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class GoRefInstallerTest {
    delegate bool EnumProc(IntPtr hwnd, IntPtr param);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr hwnd, EnumProc fn, IntPtr param);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc fn, IntPtr param);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out int pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder text, int max);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder text, int max);
    [DllImport("user32.dll")] public static extern IntPtr SendMessage(IntPtr h,int msg,IntPtr w,IntPtr l);
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr child,uint flags);
    [DllImport("user32.dll")] static extern IntPtr GetDlgItem(IntPtr parent,int id);
    public static void Finish(IntPtr child) {
        Toggle(GetDlgItem(GetAncestor(child,2),1));
    }
    public static IntPtr FindBox(int id) {
        IntPtr check=IntPtr.Zero;
        EnumWindows(delegate(IntPtr root, IntPtr ignore) {
            int pid; GetWindowThreadProcessId(root,out pid);
            if(pid!=id)return true;
            EnumChildWindows(root,delegate(IntPtr child,IntPtr x){
                StringBuilder s=new StringBuilder(256);
                GetClassName(child,s,256);
                if(s.ToString()!="Button")return true;
                GetWindowText(child,s,256);
                if(s.ToString().Contains(".goref")) {
                    check=child;
                    Console.WriteLine(s.ToString());
                    return false;
                }
                return true;
            },IntPtr.Zero);
            return check==IntPtr.Zero;
        },IntPtr.Zero);
        return check;
    }
    public static int State(IntPtr box) {return (int)SendMessage(box,0xF0,IntPtr.Zero,IntPtr.Zero);}
    public static void Toggle(IntPtr box) {SendMessage(box,0xF5,IntPtr.Zero,IntPtr.Zero);}
}
'@
function Test-GoRefChoice([string[]]$Flags, [int]$Expected, [switch]$Toggle) {
    $params = @{FilePath=$path; WindowStyle='Hidden'; PassThru=$true}
    if ($Flags) { $params.ArgumentList = $Flags }
    $wizard = Start-Process @params
    try {
        if ($Flags -notcontains '/S' -and $Flags -notcontains '/P') {
            for ($i=0; $i -lt 50; $i++) {
                Start-Sleep -Milliseconds 100
                $box = [GoRefInstallerTest]::FindBox($wizard.Id)
                if ($box -ne [IntPtr]::Zero) { break }
            }
            if ($box -eq [IntPtr]::Zero) { throw "Finish checkbox missing" }
            $initial = [int]($Flags -notcontains '/NOASSOC')
            if ([GoRefInstallerTest]::State($box) -ne $initial) { throw "Wrong default state" }
            if ($Toggle) { [GoRefInstallerTest]::Toggle($box) }
            [GoRefInstallerTest]::Finish($box)
        }
        if (!$wizard.WaitForExit(5000)) { throw "Finish test timeout" }
        if ($wizard.ExitCode -ne $Expected) { throw "Expected state $Expected, got $($wizard.ExitCode)" }
    } finally {
        if (!$wizard.HasExited) { Stop-Process -InputObject $wizard }
    }
}
try {
    foreach ($language in 'TradChinese','English') {
        & (Join-Path $nsis 'makensis.exe') /V2 /INPUTCHARSET UTF8 "/DTEST_EXE=$path" "/DTEST_LANGUAGE=$language" tests/finish.nsi
        if ($LASTEXITCODE) { throw 'NSIS fixture failed to compile' }
        Test-GoRefChoice -Expected 41
        Test-GoRefChoice -Expected 42 -Toggle
        Test-GoRefChoice -Expected 41 -Flags '/NOASSOC' -Toggle
        Test-GoRefChoice -Expected 41 -Flags '/S'
        Test-GoRefChoice -Expected 42 -Flags '/S','/NOASSOC'
        Test-GoRefChoice -Expected 41 -Flags '/P'
        Test-GoRefChoice -Expected 42 -Flags '/P','/NOASSOC'
        Write-Output "PASS $language finish defaults, opt out, re-enable, silent/passive installs and /NOASSOC"
    }
} finally {
    if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
}
