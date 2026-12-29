#Requires -Version 5.1
# Target only the new test process. No global input, focus changes or user account calls.
param([string]$App = 'dist\windows-x64\Blood Agency.exe', [string]$Cli = 'dist\windows-x64\agency.exe', [string]$VoiceFixture = '')
$ErrorActionPreference = 'Stop'
$App = (Resolve-Path -LiteralPath $App).Path
$Cli = (Resolve-Path -LiteralPath $Cli).Path
$base = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$path = Join-Path $base ('blood-agency-ui-' + [Guid]::NewGuid().ToString('N'))
$prior = $env:BLOOD_AGENCY_HOME
$priorVoice = $env:BLOOD_AGENCY_VOICE_DIR
$priorIntro = $env:BLOOD_AGENCY_NO_INTRO
$env:BLOOD_AGENCY_NO_INTRO = '1'
New-Item -Path $path -ItemType Directory -ErrorAction Stop | Out-Null
$env:BLOOD_AGENCY_HOME = $path
$window = $null
function Invoke-AgencyWindow([string]$options) {
    $proc = Start-Process -FilePath $App -ArgumentList $options -WindowStyle Hidden -PassThru
    if (!$proc.WaitForExit(20000)) { $proc.Kill(); throw "Window hung during $options" }
    if ($proc.ExitCode) { throw "Window returned $($proc.ExitCode) during $options" }
}
function Invoke-FixtureCli {
    & $Cli @args
    if ($LASTEXITCODE) { throw "CLI failed for $args" }
}
if (!('BloodAgencyWindowTest' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class BloodAgencyWindowTest {
    private delegate bool EnumFunc(IntPtr h, IntPtr lp);
    [DllImport("user32.dll")] private static extern bool EnumWindows(EnumFunc cb,IntPtr lp);
    [DllImport("user32.dll")] private static extern uint GetWindowThreadProcessId(IntPtr h,out uint pid);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] private static extern int GetWindowText(IntPtr h,StringBuilder s,int n);
    [DllImport("user32.dll",EntryPoint="PostMessageW")] private static extern bool PostMessage(IntPtr h,uint msg,IntPtr w,IntPtr l);
    [DllImport("user32.dll")] private static extern bool GetClientRect(IntPtr h,out Rect rect);
    [DllImport("user32.dll")] private static extern uint GetDpiForWindow(IntPtr h);
    [StructLayout(LayoutKind.Sequential)] private struct Rect { public int left,top,right,bottom; }
    public static IntPtr Find(uint pid) {
        IntPtr target=IntPtr.Zero;
        EnumWindows(delegate(IntPtr h, IntPtr lp) {
            uint candidate;
            GetWindowThreadProcessId(h,out candidate);
            if (candidate!=pid) return true;
            var name=new StringBuilder(128);
            GetWindowText(h,name,name.Capacity);
            if(!name.ToString().StartsWith("Blood Agency")) return true;
            target=h;
            return false;
        },IntPtr.Zero);
        return target;
    }
    public static void Post(uint pid,IntPtr h,uint msg,int w,int l) {
        uint found;
        GetWindowThreadProcessId(h,out found);
        if(found!=pid || !PostMessage(h,msg,new IntPtr(w),new IntPtr(l))) throw new Exception("Fixture window unavailable");
    }
    public static void ClickAt(uint pid,IntPtr h,int x,int y,bool right) {
        double scale=GetDpiForWindow(h)/96.0;
        int pos=(int)Math.Round(x*scale) | ((int)Math.Round(y*scale)<<16);
        Post(pid,h,0x200,0,pos);
        Post(pid,h,right?0x204u:0x201u,right?2:1,pos);
        Post(pid,h,right?0x205u:0x202u,0,pos);
    }
    public static void Composer(uint pid,IntPtr h) {
        Rect r;
        if(!GetClientRect(h,out r)) throw new Exception("Cannot inspect fixture");
        double scale=GetDpiForWindow(h)/96.0;
        int x=r.right/2;
        int y=r.bottom-(int)(scale*124);
        int pos=x | (y<<16);
        Post(pid,h,0x200,0,pos);
        Post(pid,h,0x201,1,pos);
        Post(pid,h,0x202,0,pos);
    }
    public static void SelectDraft(uint pid,IntPtr h) {
        Rect r;
        if(!GetClientRect(h,out r)) throw new Exception("Cannot inspect fixture");
        double scale=GetDpiForWindow(h)/96.0;
        int y=r.bottom-(int)(scale*(r.bottom/scale<725?108:124));
        int end=r.right/2 | (y<<16);
        double width=r.right/scale;
        double left=width<1030?217:239;
        double right=width-(width>=1090?253:0);
        double field=(left+right-Math.Min(848,right-left-(r.bottom/scale<725?36:56)))/2.0;
        int start=(int)Math.Round(scale*(field+14)) | (y<<16);
        Post(pid,h,0x200,0,end);
        Post(pid,h,0x201,1,end);
        System.Threading.Thread.Sleep(110);
        Post(pid,h,0x200,1,start);
        System.Threading.Thread.Sleep(100);
        Post(pid,h,0x202,0,start);
    }
    public static void Voice(uint pid,IntPtr h,int step) {
        Rect r;
        if(!GetClientRect(h,out r)) throw new Exception("Cannot inspect fixture");
        double scale=GetDpiForWindow(h)/96.0;
        double width=r.right/scale,height=r.bottom/scale;
        bool tight=height<725;
        double left=width<1030?217:239;
        double right=width-(width>=1090?253:0);
        double edge=(left+right+Math.Min(848,right-left-(tight?36:56)))/2.0;
        // The wider Queue button shifts the microphone left while waiting on Inbox.
        double x=step==3?edge-103:step==0?edge-70:width/2+(step==1?160:193);
        double y=(step==0 || step==3)?height-(tight?67:75):height/2+(step==1?-6:172);
        int pos=(int)Math.Round(x*scale) | ((int)Math.Round(y*scale)<<16);
        Post(pid,h,0x200,0,pos);
        Post(pid,h,0x201,1,pos);
        Post(pid,h,0x202,0,pos);
    }
}
'@
}
function Test-FirstLaunchControls([switch]$Standalone) {
    # Inspect the real native accessibility tree in a hidden fixture window.
    # Only send keyboard messages to the process we start here.
    Add-Type -AssemblyName UIAutomationClient
    Add-Type -AssemblyName UIAutomationTypes
    $options = @{FilePath=$App;WindowStyle='Hidden';PassThru=$true}
    if ($Standalone) { $options.ArgumentList='--tour' }
    $probe = Start-Process @options
    try {
        $handle = [IntPtr]::Zero
        for ($n=0; $n -lt 80; $n++) {
            Start-Sleep -Milliseconds 100
            $handle = [BloodAgencyWindowTest]::Find($probe.Id)
            if ($handle -eq [IntPtr]::Zero) {continue}
            $root = [System.Windows.Automation.AutomationElement]::FromHandle($handle)
            if ($root.Current.ProcessId -ne $probe.Id) {throw 'Unexpected UI Automation target'}
            $nodes = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
            if ($nodes.Count -gt 3) {break}
        }
        function Send-TourKey([int]$key) {
            [BloodAgencyWindowTest]::Post($probe.Id,$handle,0x100,$key,1)
            [BloodAgencyWindowTest]::Post($probe.Id,$handle,0x101,$key,1)
            Start-Sleep -Milliseconds 155
        }
        function Assert-TourText([string[]]$expectedNames) {
            for ($n=0; $n -lt 35; $n++) {
                $nodes = $root.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
                $names = @($nodes | ForEach-Object { $_.Current.Name })
                if (!@($expectedNames | Where-Object { $names -notcontains $_ }).Count) {return}
                Start-Sleep -Milliseconds 100
            }
            throw "Expected $expectedNames. Found $names"
        }
        if (!$Standalone) {
            if (!$nodes -or $nodes.Count -lt 4) {throw 'No native welcome controls'}
            $names = @($nodes | ForEach-Object { $_.Current.Name })
            $buttons = @($nodes | Where-Object { $_.Current.IsKeyboardFocusable -and $_.Current.ControlType.ProgrammaticName -eq 'ControlType.Button' } | ForEach-Object { $_.Current.Name })
            $expected = @('Take a tour','Use a local model','Set up a provider','Skip for now')
            if (($buttons -join '|') -ne ($expected -join '|')) {throw "First launch actions changed. Found $buttons"}
            foreach ($name in $expected) {
                if (@($names | Where-Object {$_ -eq $name}).Count -ne 1) {throw "Missing or duplicate control label $name"}
            }
            Send-TourKey 9
            Send-TourKey 13
        }
        Assert-TourText @('Start with a project','1 of 7','Next','Skip tour')
        Send-TourKey 39
        Assert-TourText @('Choose who does the work','Back')
        Send-TourKey 37
        Assert-TourText @('1 of 7')
        foreach ($n in 2..7) {
            Send-TourKey 13
            Assert-TourText @("$n of 7")
        }
        if ($Standalone) {
            Assert-TourText @('Close tour')
            Send-TourKey 13
            if (!$probe.WaitForExit(5000) -or $probe.ExitCode) {throw 'Standalone tour stayed open'}
            if (Get-ChildItem -LiteralPath $path -Force) {throw 'Standalone tour wrote workspace files'}
            Write-Output 'PASS standalone desktop tour, no workspace files'
            return
        }
        Assert-TourText @('Open Providers','Go to chat')
        Send-TourKey 13
        Assert-TourText @('AI providers','Take a tour')
        Send-TourKey 112
        Assert-TourText @('1 of 7')
        Send-TourKey 27
        Assert-TourText @('AI providers','Take a tour')
        [BloodAgencyWindowTest]::Post($probe.Id,$handle,0x10,0,0)
        if (!$probe.WaitForExit(5000) -or $probe.ExitCode) {throw 'Tour did not close cleanly'}
        $after = Get-Content -LiteralPath (Join-Path $path 'agency.json') -Raw | ConvertFrom-Json
        if ($after.settings.welcome_pending -or $after.missions.Count -or $after.posts.Count -or $after.artifacts.Count) {
            throw 'Tour did not dismiss onboarding cleanly'
        }
        Write-Output 'PASS Windows UI Automation welcome, seven tour steps, Back, Enter, F1 replay and Escape'
    } finally {
        if (!$probe.HasExited) { $probe.Kill(); $probe.WaitForExit() }
        $probe.Dispose()
    }
}
try {
    Test-FirstLaunchControls -Standalone
    Test-FirstLaunchControls
    Invoke-FixtureCli init
    Invoke-FixtureCli set notifications off
    Invoke-FixtureCli set retries 0
    Invoke-FixtureCli provider 1 --enabled off
    Invoke-FixtureCli provider 2 --enabled off
    Invoke-FixtureCli provider 3 --endpoint http://127.0.0.1:1/v1/chat/completions --model testing
    Invoke-FixtureCli edit-agent 102 --provider 3
    Invoke-AgencyWindow '--smoke'
    foreach ($view in @('chat','edit-agent','memory','team','settings','edit-project','edit-voice','edit-attachments')) {
        $png = Join-Path $path "$view.png"
        $size = if ($view -eq 'chat') { '840 580' } else { '1320 850' }
        $itemId = if ($view -eq 'edit-agent') { 102 } else { 0 }
        Invoke-AgencyWindow ('--snapshot "' + $png + '" ' + $view + ' ' + $size + ' ' + $itemId + ' --current')
        $bytes = [IO.File]::ReadAllBytes($png)
        if ($bytes.Length -lt 10000 -or $bytes[0] -ne 137 -or $bytes[1] -ne 80) { throw "Invalid $view snapshot" }
    }
    $window = Start-Process -FilePath $App -WindowStyle Hidden -PassThru
    $hwnd = [IntPtr]::Zero
    for ($i=0; $i -lt 60; $i++) {
        Start-Sleep -Milliseconds 150
        $hwnd = [BloodAgencyWindowTest]::Find($window.Id)
        if ($hwnd -ne [IntPtr]::Zero) { break }
    }
    if ($hwnd -eq [IntPtr]::Zero) { throw 'No native window was created.' }
    Start-Sleep -Milliseconds 800
    $guard = Start-Process -FilePath $Cli -WindowStyle Hidden -ArgumentList 'group Concurrent' -PassThru -Wait
    if ($guard.ExitCode -eq 0) { throw 'Workspace accepted two writers.' }
    # Pin from the native group menu. The click must not collapse the group.
    [BloodAgencyWindowTest]::ClickAt($window.Id,$hwnd,95,270,$true)
    Start-Sleep -Milliseconds 400
    [BloodAgencyWindowTest]::ClickAt($window.Id,$hwnd,180,397,$false)
    for ($i=0; $i -lt 15; $i++) {
        Start-Sleep -Milliseconds 200
        $afterPin = (Invoke-FixtureCli status --json | ConvertFrom-Json)
        if ($afterPin.settings.pins -contains 10) { break }
    }
    if ($i -eq 15 -or $afterPin.missions.Count) { throw 'Native group context menu did not pin the group safely.' }
    [BloodAgencyWindowTest]::ClickAt($window.Id,$hwnd,95,306,$true)
    Start-Sleep -Milliseconds 350
    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x100,27,1)
    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x101,27,1)
    Start-Sleep -Milliseconds 300
    Write-Output 'PASS Win32 group context menu, pin, project menu and Escape.'
    [BloodAgencyWindowTest]::Composer($window.Id,$hwnd)
    Start-Sleep -Milliseconds 350
    foreach ($char in 'Replace this text'.ToCharArray()) {
        [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x102,[int]$char,1)
        Start-Sleep -Milliseconds 30
    }
    Start-Sleep -Milliseconds 250
    [BloodAgencyWindowTest]::SelectDraft($window.Id,$hwnd)
    Start-Sleep -Milliseconds 200
    $prompt = 'Review the launch plan'
    foreach ($char in $prompt.ToCharArray()) {
        [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x102,[int]$char,1)
        Start-Sleep -Milliseconds 32
    }
    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x100,13,0x1C0001)
    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x101,13,0x1C0001)
    for ($i=0; $i -lt 40; $i++) {
        Start-Sleep -Milliseconds 250
        if ($window.HasExited) { throw "Input fixture exited before submission with code $($window.ExitCode)." }
        $state = Invoke-FixtureCli status --json | ConvertFrom-Json
        if ($state.inbox.Count -gt 0) { break }
    }
    if ($state.missions[0].goal -ne $prompt -or $state.inbox.Count -ne 1 -or $state.inbox[0].resolved) {
        throw "Unexpected Win32 text after replacing selection '$($state.missions[0].goal)' with $($state.inbox.Count) decisions."
    }
    [BloodAgencyWindowTest]::Composer($window.Id,$hwnd)
    Start-Sleep -Milliseconds 250
    $followUp = 'After the review'
    foreach ($char in $followUp.ToCharArray()) {
        [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x102,[int]$char,1)
        Start-Sleep -Milliseconds 32
    }
    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x100,13,0x1C0001)
    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x101,13,0x1C0001)
    for ($i=0; $i -lt 20; $i++) {
        Start-Sleep -Milliseconds 200
        $state = Invoke-FixtureCli status --json | ConvertFrom-Json
        if ($state.queue.Count -gt 0) { break }
    }
    if ($state.missions.Count -ne 1 -or $state.queue.Count -ne 1 -or $state.queue[0].text -ne $followUp) { throw 'Enter did not queue the follow-up behind an Inbox decision.' }
    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x10,0,0)
    if (!$window.WaitForExit(5000)) { throw 'The native window did not exit.' }
    Write-Output 'PASS Win32 native launch, eight renders, targeted mouse drag and text replacement, send, writer guard, Inbox and queue.'
    if ($VoiceFixture) {
        # Launch a private copy beside only the protocol fixture. No real microphone.
        $fixtureRoot = Join-Path $path 'speech'
        $env:BLOOD_AGENCY_VOICE_DIR = Join-Path $fixtureRoot 'voice'
        $env:BLOOD_AGENCY_HOME = Join-Path $fixtureRoot 'data'
        New-Item -ItemType Directory -Path $env:BLOOD_AGENCY_VOICE_DIR -Force | Out-Null
        Copy-Item -LiteralPath $App -Destination (Join-Path $fixtureRoot 'fixture.exe')
        Copy-Item -LiteralPath (Resolve-Path -LiteralPath $VoiceFixture).Path -Destination (Join-Path $env:BLOOD_AGENCY_VOICE_DIR 'agency-voice.exe')
        Copy-Item -LiteralPath (Resolve-Path -LiteralPath $VoiceFixture).Path -Destination (Join-Path $env:BLOOD_AGENCY_VOICE_DIR 'agency-voice-vulkan.exe')
        [IO.File]::WriteAllText((Join-Path $env:BLOOD_AGENCY_VOICE_DIR 'ggml-small-q5_1.bin'),'fixture')
        $log = Join-Path $env:BLOOD_AGENCY_VOICE_DIR 'listens.log'
        Invoke-FixtureCli init
        Invoke-FixtureCli set notifications off
        Invoke-FixtureCli set retries 0
        Invoke-FixtureCli provider 1 --enabled off
        Invoke-FixtureCli provider 2 --enabled off
        Invoke-FixtureCli provider 3 --endpoint http://127.0.0.1:1/v1/chat/completions --model testing
        Invoke-FixtureCli use 100 3
        foreach ($attempt in 1,2) {
            $window = Start-Process -FilePath (Join-Path $fixtureRoot 'fixture.exe') -WindowStyle Hidden -PassThru
            for ($i=0; $i -lt 60; $i++) {
                Start-Sleep -Milliseconds 140
                $hwnd = [BloodAgencyWindowTest]::Find($window.Id)
                if ($hwnd -ne [IntPtr]::Zero) { break }
            }
            if ($hwnd -eq [IntPtr]::Zero) { throw 'No voice test window.' }
            Start-Sleep -Milliseconds 750
            [BloodAgencyWindowTest]::Voice($window.Id,$hwnd,0)
            if ($attempt -eq 1) {
                Start-Sleep -Milliseconds 350
                if (Test-Path -LiteralPath $log) { throw 'Voice started before setup.' }
                [BloodAgencyWindowTest]::Voice($window.Id,$hwnd,1)
                Start-Sleep -Milliseconds 350
                [BloodAgencyWindowTest]::Voice($window.Id,$hwnd,2)
            }
            for ($i=0; $i -lt 30; $i++) {
                Start-Sleep -Milliseconds 150
                # The fixture briefly holds an exclusive log handle during each write.
                try {
                    if ((Test-Path -LiteralPath $log) -and @([IO.File]::ReadAllLines($log)).Count -eq $attempt) { break }
                } catch [IO.IOException] { continue }
            }
            if ($i -eq 30) { throw "Voice did not start on attempt $attempt" }
            Start-Sleep -Milliseconds 400
            $key = if ($attempt -eq 1) { 27 } else { 13 }
            [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x100,$key,1)
            [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x101,$key,1)
            Start-Sleep -Milliseconds 800
            $state = Invoke-FixtureCli status --json | ConvertFrom-Json
            if ($state.settings.voice_language -ne 'en') { throw 'Language missing from settings.' }
            if ($attempt -eq 1 -and $state.missions.Count) { throw 'Escape submitted an unwanted message.' }
            if ($attempt -eq 2 -and ($state.missions.Count -ne 1 -or $state.missions[0].goal -ne 'Fixture speech')) { throw 'Expected exactly one send after a single Enter.' }
            [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x10,0,0)
            if (!$window.WaitForExit(5000)) { throw 'Voice test window did not exit.' }
        }
        $attempts = Join-Path $env:BLOOD_AGENCY_VOICE_DIR 'attempts.log'
        if (!(Test-Path -LiteralPath $attempts) -or @([IO.File]::ReadAllLines($attempts)).Count -ne 2) { throw 'Expected one GPU attempt and one CPU fallback per click.' }
        Write-Output 'PASS Win32 automatic CPU fallback, first use, Escape, restart and one Enter to send.'
        $sourceVoice = Join-Path (Split-Path -Parent $App) 'voice'
        $gpu = Join-Path $sourceVoice 'agency-voice-vulkan.exe'
        if (Test-Path -LiteralPath $gpu) {
            Push-Location $sourceVoice
            try {
                $device = & $gpu auto --probe
                $hardware = !$LASTEXITCODE -and $device -match '^DEVICE GPU '
            } finally { Pop-Location }
            if ($hardware) {
                # The fake --listen worker passes only --replay to the real
                # GPU worker. This exercises the GUI protocol without a mic.
                Copy-Item -LiteralPath $gpu -Destination (Join-Path $env:BLOOD_AGENCY_VOICE_DIR 'agency-voice-replay.exe')
                Copy-Item -LiteralPath (Join-Path $sourceVoice 'ggml-small-q5_1.bin') -Destination $env:BLOOD_AGENCY_VOICE_DIR -Force
                Copy-Item -LiteralPath (Join-Path $PSScriptRoot '../.tools/voice/whisper.cpp-1.9.6/samples/jfk.wav') -Destination (Join-Path $env:BLOOD_AGENCY_VOICE_DIR 'speech.wav')
                $env:BLOOD_AGENCY_HOME = Join-Path $fixtureRoot 'gpu-data'
                Invoke-FixtureCli init
                Invoke-FixtureCli set notifications off
                Invoke-FixtureCli set retries 0
                Invoke-FixtureCli provider 1 --enabled off
                Invoke-FixtureCli provider 2 --enabled off
                Invoke-FixtureCli provider 3 --endpoint http://127.0.0.1:1/v1/chat/completions --model testing
                Invoke-FixtureCli use 100 3
                Invoke-FixtureCli set voice-language auto
                # The local endpoint leaves an open Inbox decision after the first
                # submission. Replaying again must queue exactly one final transcript.
                foreach ($busy in 0,1) {
                    $window = Start-Process -FilePath (Join-Path $fixtureRoot 'fixture.exe') -WindowStyle Hidden -PassThru
                    for ($i=0; $i -lt 60; $i++) {
                        Start-Sleep -Milliseconds 140
                        $hwnd = [BloodAgencyWindowTest]::Find($window.Id)
                        if ($hwnd -ne [IntPtr]::Zero) { break }
                    }
                    if ($hwnd -eq [IntPtr]::Zero) { throw 'GPU replay window unavailable.' }
                    Start-Sleep -Milliseconds 750
                    [BloodAgencyWindowTest]::Voice($window.Id,$hwnd,(3*$busy))
                    Start-Sleep -Milliseconds 3500
                    if (@([IO.File]::ReadAllLines($attempts)).Count -ne (3+$busy)) { throw "Microphone control was missed with busy=$busy" }
                    $before = Invoke-FixtureCli status --json | ConvertFrom-Json
                    if ($before.missions.Count -ne $busy -or $before.queue.Count) { throw 'A partial transcript was sent.' }
                    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x100,13,1)
                    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x101,13,1)
                    for ($i=0; $i -lt 115; $i++) {
                        Start-Sleep -Milliseconds 200
                        $state = Invoke-FixtureCli status --json | ConvertFrom-Json
                        if ($state.missions.Count -eq 1 -and $state.queue.Count -eq $busy -and $state.inbox.Count) { break }
                    }
                    $result = if ($busy) { $state.queue[0].text } else { $state.missions[0].goal }
                    if ($state.missions.Count -ne 1 -or !$state.inbox.Count -or $state.queue.Count -ne $busy -or $result -notmatch 'what you can do for your country') {
                        $trace = Get-Content -Path (Join-Path $env:BLOOD_AGENCY_VOICE_DIR '*.log')
                        throw "GPU replay failed. $trace. Runs $($state.missions.Count). Queued $($state.queue.Count). Goal $($state.missions[0].goal)"
                    }
                    [BloodAgencyWindowTest]::Post($window.Id,$hwnd,0x10,0,0)
                    if (!$window.WaitForExit(5000)) { throw 'GPU replay window did not exit.' }
                }
                if (@([IO.File]::ReadAllLines($attempts)).Count -ne 4) { throw 'Unexpected GPU attempt count.' }
                Write-Output "PASS Win32 live Auto, one send and one queued follow-up via hardware replay. $device"
            }
        }
    }
} finally {
    if ($window -and !$window.HasExited) { $window.Kill(); $window.WaitForExit() }
    $env:BLOOD_AGENCY_HOME = $prior
    $env:BLOOD_AGENCY_VOICE_DIR = $priorVoice
    $env:BLOOD_AGENCY_NO_INTRO = $priorIntro
    $resolved = (Resolve-Path -LiteralPath $path).Path
    if ($resolved -eq $path -and [IO.Path]::GetFileName($path) -match '^blood-agency-ui-[a-f0-9]{32}$' -and $path.StartsWith($base)) {
        Remove-Item -LiteralPath $resolved -Recurse -Force
    }
}
