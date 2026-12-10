# Install the NGP presence bot as a Windows logon task.
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$state = Join-Path $env:LOCALAPPDATA 'NGP Hub'
$keyFile = Join-Path $state 'discord-bridge.dpapi'
if (-not (Test-Path -LiteralPath $keyFile)) { throw 'Run resume-discord.ps1 once to establish the encrypted bridge key first.' }
$node = (Get-Command node.exe -ErrorAction Stop).Source
$task = 'NGP Discord Presence'
$target = Join-Path $state 'presence-bot'
New-Item -ItemType Directory -Path $target -Force | Out-Null

# Verify the token before saving it, and never print it.
$secret = Read-Host 'Discord bot token (hidden)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
try {
    $token = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
    $bot = Invoke-RestMethod -Uri 'https://discord.com/api/v10/users/@me' -Headers @{Authorization="Bot $token"} -UseBasicParsing
    if (-not $bot.bot) { throw 'A bot token is required.' }
    $guilds = @(Invoke-RestMethod -Uri 'https://discord.com/api/v10/users/@me/guilds?limit=200' -Headers @{Authorization="Bot $token"} -UseBasicParsing)
    $guilds = @($guilds | Where-Object {$_.id -and $_.name})
    if ($guilds.Count -eq 1) { $guild = [string]$guilds[0].id }
    else {
        foreach ($g in $guilds) { Write-Host "$($g.name): $($g.id)" }
        $guild = (Read-Host 'NGP Discord server ID').Trim()
        if ($guild -notin $guilds.id) { throw 'Bot is not installed in that server.' }
    }
    if ($guild -notmatch '^\d{17,20}$') { throw 'Invalid server ID.' }
    ConvertFrom-SecureString $secret | Set-Content -LiteralPath (Join-Path $state 'discord-bot.dpapi') -Encoding ASCII
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
    $secret.Dispose()
    $token = $null
}

Copy-Item -LiteralPath (Join-Path $root 'presence-bot\index.mjs'),(Join-Path $root 'presence-bot\package.json') -Destination $target -Force
& npm.cmd install --prefix $target
if ($LASTEXITCODE -ne 0) { throw 'Bot dependency installation failed.' }
@{ guild=$guild; node=$node } | ConvertTo-Json -Compress | Set-Content -LiteralPath (Join-Path $state 'presence-config.json') -Encoding UTF8

$runner = @'
$ErrorActionPreference = 'Stop'
$state = $PSScriptRoot
function Read-Key($name) {
    $secure = (Get-Content -LiteralPath (Join-Path $state $name) -Raw).Trim() | ConvertTo-SecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose() }
}
$config = Get-Content -LiteralPath (Join-Path $state 'presence-config.json') -Raw | ConvertFrom-Json
$env:DISCORD_BOT_TOKEN = Read-Key 'discord-bot.dpapi'
$env:DISCORD_BRIDGE_SECRET = Read-Key 'discord-bridge.dpapi'
$env:DISCORD_GUILD_ID = $config.guild
$env:NGP_ORIGIN = 'https://ngp-hub.nicholasgameproductions.workers.dev'
$log = Join-Path $state 'presence.log'
$entry = Join-Path $state 'presence-bot\index.mjs'
try {
    while ($true) {
        if ((Test-Path -LiteralPath $log) -and (Get-Item -LiteralPath $log).Length -gt 5242880) {
            Move-Item -LiteralPath $log -Destination (Join-Path $state 'presence.previous.log') -Force
        }
        Add-Content -LiteralPath $log -Value ("Starting bot: " + (Get-Date -Format o))
        $ErrorActionPreference = 'Continue'
        & $config.node $entry 2>&1 | Out-File -LiteralPath $log -Append -Encoding utf8
        $exitCode = $LASTEXITCODE
        $ErrorActionPreference = 'Stop'
        Add-Content -LiteralPath $log -Value "Bot exited ($exitCode). Restarting in 30 seconds."
        Start-Sleep -Seconds 30
    }
} finally {
    Remove-Item Env:DISCORD_BOT_TOKEN,Env:DISCORD_BRIDGE_SECRET,Env:DISCORD_GUILD_ID,Env:NGP_ORIGIN -ErrorAction SilentlyContinue
}
'@
$runnerPath = Join-Path $state 'run-presence.ps1'
Set-Content -LiteralPath $runnerPath -Value $runner -Encoding UTF8
$user = [Security.Principal.WindowsIdentity]::GetCurrent().Name
$existing = Get-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue
if ($existing) { Stop-ScheduledTask -TaskName $task -ErrorAction SilentlyContinue }
$action = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument ('-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "' + $runnerPath + '"')
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $user
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit ([TimeSpan]::Zero) -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew -RestartCount 10 -RestartInterval (New-TimeSpan -Minutes 1)
Register-ScheduledTask -TaskName $task -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName $task
Write-Host 'NGP presence installed. It starts at Windows sign-in and restarts on failure.' -ForegroundColor Green
Write-Host "Log: $(Join-Path $state 'presence.log')"
Write-Host 'Keep this PC powered on, awake and signed in. No terminal needs to remain open.'
