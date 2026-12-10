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
    Write-Host 'The existing Discord application ID and client secret will not be changed.'
    Write-Host 'This replaces only DISCORD_BRIDGE_SECRET, because the previous setup did not retain its value.'
    if ((Read-Host 'Type SETUP to continue').Trim() -ne 'SETUP') { throw 'Cancelled.' }

    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $bridge = [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
    [Array]::Clear($bytes,0,$bytes.Length)

    # Use the individual secret command to deploy just this binding.
    $bridge | & npx.cmd --yes wrangler secret put DISCORD_BRIDGE_SECRET --name $worker
    if ($LASTEXITCODE -ne 0) { throw 'Could not update the bridge secret.' }

    $ready = $false
    for ($attempt = 1; $attempt -le 12; $attempt++) {
        try {
            $health = Invoke-RestMethod -Uri "$origin/api/account/features/discord-bridge" -Headers @{Authorization="Bearer $bridge";'Cache-Control'='no-cache'} -UseBasicParsing -TimeoutSec 15
            if ($null -ne $health.PSObject.Properties['ids']) { $ready = $true; break }
        } catch {
            $status = $_.Exception.Response.StatusCode
            Write-Host "Bridge check $attempt of 12 ($status)." -ForegroundColor Yellow
        }
        if ($attempt -lt 12) { Start-Sleep -Seconds 5 }
    }
    if (-not $ready) {
        Write-Host 'The live Worker still rejects the updated secret. Check the active deployment and Worker name in Cloudflare. Do not deploy the old downloaded source.'
        & npx.cmd --yes wrangler secret list --name $worker
        throw 'Bridge verification failed; bot not started.'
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
