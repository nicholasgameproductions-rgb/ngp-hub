# Legacy ngp-hub Worker only. For production ngp-lol use configure-ngp-lol-discord.ps1.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$origin = 'https://ngp-hub.nicholasgameproductions.workers.dev'
$worker = 'ngp-hub'
$secure = Read-Host 'Bot token (hidden)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $botToken = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose() }

try {
    $bot = Invoke-RestMethod -Uri 'https://discord.com/api/v10/users/@me' -Headers @{Authorization="Bot $botToken"} -UseBasicParsing
    if (-not $bot.bot) { throw 'A bot token is required.' }
    $servers = @(Invoke-RestMethod -Uri 'https://discord.com/api/v10/users/@me/guilds?limit=200' -Headers @{Authorization="Bot $botToken"} -UseBasicParsing)
    $servers = @($servers | Where-Object { $_.id -and $_.name })
    if ($servers.Count -eq 1) { $guild = [string]$servers[0].id; Write-Host "Using $($servers[0].name)" }
    else {
        foreach ($server in $servers) { Write-Host "$($server.name): $($server.id)" }
        $guild = (Read-Host 'Enter your NGP server ID').Trim()
        if ($guild -notmatch '^\d{17,20}$' -or ($servers.Count -gt 0 -and $guild -notin $servers.id)) { throw 'Invalid server ID.' }
    }
    # Retain the bridge key encrypted for this Windows user, so a failed
    # deployment check never requires generating yet another key.
    $stateDir = Join-Path $env:LOCALAPPDATA 'NGP Hub'
    $keyFile = Join-Path $stateDir 'discord-bridge.dpapi'
    $newKey = -not (Test-Path -LiteralPath $keyFile)
    if (-not $newKey) {
        $saved = (Get-Content -LiteralPath $keyFile -Raw).Trim() | ConvertTo-SecureString
        $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($saved)
        try { $bridge = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $saved.Dispose() }
        if ($bridge -notmatch '^[a-f0-9]{64}$') { throw 'Saved bridge key is invalid.' }
        Write-Host 'Using the existing encrypted bridge key.'
    } else {
        Write-Host 'This replaces only DISCORD_BRIDGE_SECRET. The Discord app ID and client secret stay unchanged.'
        if ((Read-Host 'Type SETUP to continue').Trim() -ne 'SETUP') { throw 'Cancelled.' }
        $bytes = New-Object byte[] 32
        $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
        $bridge = [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
        [Array]::Clear($bytes,0,$bytes.Length)
        New-Item -ItemType Directory -Path $stateDir -Force | Out-Null
        ConvertTo-SecureString $bridge -AsPlainText -Force | ConvertFrom-SecureString | Set-Content -LiteralPath $keyFile -Encoding ASCII
    }

    function Test-Bridge {
        try {
            $result = Invoke-RestMethod -Uri "$origin/api/account/features/discord-bridge" -Headers @{Authorization="Bearer $bridge";'Cache-Control'='no-cache'} -UseBasicParsing -TimeoutSec 15
            return ($null -ne $result.PSObject.Properties['ids'])
        } catch { return $false }
    }

    $ready = Test-Bridge
    if (-not $ready) {
        if (-not $newKey) {
            Write-Host 'The saved key is not accepted yet. Do not rotate it again.'
            $retry = (Read-Host 'Type DEPLOY to re-upload the same key, or press Enter to check only').Trim()
        } else { $retry = 'DEPLOY' }
        if ($retry -eq 'DEPLOY') {
            $bridge | & npx.cmd --yes wrangler secret put DISCORD_BRIDGE_SECRET --name $worker
            if ($LASTEXITCODE -ne 0) { throw 'Could not update the bridge secret. The encrypted key was retained for retry.' }
        }
        Write-Host 'Checking the deployed bridge. Durable Object updates may be deferred for up to five minutes.'
        for ($attempt = 1; $attempt -le 36; $attempt++) {
            if (Test-Bridge) { $ready = $true; break }
            Write-Host "Bridge not authorized yet ($attempt/36). The key has not been changed." -ForegroundColor Yellow
            if ($attempt -lt 36) { Start-Sleep -Seconds 10 }
        }
    }
    if (-not $ready) {
        Write-Host 'The encrypted key is saved for next time; no need to reset your Discord app.'
        & npx.cmd --yes wrangler secret list --name $worker
        & npx.cmd --yes wrangler deployments list --name $worker
        throw 'Bridge verification failed. Check which Worker deployment is serving the public site.'
    }

    Write-Host 'Bridge authorized.' -ForegroundColor Green
    & npm.cmd install --prefix presence-bot
    if ($LASTEXITCODE -ne 0) { throw 'Dependency install failed.' }
    $env:DISCORD_BOT_TOKEN = $botToken
    $env:DISCORD_GUILD_ID = $guild
    $env:DISCORD_BRIDGE_SECRET = $bridge
    $env:NGP_ORIGIN = $origin
    Start-Process "$origin/admin/"
    & npm.cmd start --prefix presence-bot
    if ($LASTEXITCODE -ne 0) { throw 'Bot startup failed.' }
} finally {
    Remove-Item Env:DISCORD_BOT_TOKEN,Env:DISCORD_GUILD_ID,Env:DISCORD_BRIDGE_SECRET,Env:NGP_ORIGIN -ErrorAction SilentlyContinue
    $botToken = $null
    $bridge = $null
}
