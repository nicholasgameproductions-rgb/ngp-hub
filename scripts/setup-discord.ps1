# Legacy ngp-hub Worker only. For production ngp-lol use configure-ngp-lol-discord.ps1.
# Run from the NGP Hub repository on Windows.
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)

function Read-Secret([string]$Prompt) {
    $secure = Read-Host $Prompt -AsSecureString
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally {
        [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
        $secure.Dispose()
    }
}

function Check-Exit([string]$Step) {
    if ($LASTEXITCODE -ne 0) { throw "$Step failed (exit $LASTEXITCODE)." }
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    throw 'Install Node.js 22 or newer from https://nodejs.org/ first.'
}
$version = (& node --version).Trim()
Check-Exit 'Node.js version check'
if ($version -notmatch '^v(\d+)\.') { throw "Could not determine Node.js version: $version" }
$major = [int]$Matches[1]
if ($major -lt 22) { throw 'Node.js 22 or newer is required.' }

$origin = 'https://ngp-hub.nicholasgameproductions.workers.dev'
$redirect = "$origin/api/account/features/discord-callback"
$worker = 'ngp-hub'

Write-Host "NGP Discord setup" -ForegroundColor Cyan
Write-Host "Create or open your application: https://discord.com/developers/applications"
Write-Host "OAuth2 redirect: $redirect"
Write-Host "On Bot, enable Presence Intent and Server Members Intent."
Write-Host "Leave Message Content Intent disabled. Save changes."
Start-Process 'https://discord.com/developers/applications'
Set-Clipboard -Value $redirect
Write-Host 'The callback URL has been copied to your clipboard.'

$id = (Read-Host 'Application ID').Trim()
if ($id -notmatch '^\d{17,20}$') { throw 'Invalid application ID.' }
$clientSecret = Read-Secret 'OAuth2 client secret (hidden)'
$botToken = Read-Secret 'Bot token (hidden)'
if (-not $clientSecret -or -not $botToken) { throw 'Both credentials are required.' }

try {
    $bot = Invoke-RestMethod -Uri 'https://discord.com/api/v10/users/@me' -Headers @{ Authorization = "Bot $botToken" }
    if (-not $bot.bot -or $bot.id -ne $id) { throw 'Token does not belong to this application.' }
} catch {
    throw 'Bot token verification failed. Check the application ID and bot token.'
}

# Discover installed guilds from the bot itself, not the public invite.
$guild = ''
$servers = @()
try {
    $servers = @(Invoke-RestMethod -Uri 'https://discord.com/api/v10/users/@me/guilds?limit=200' -Headers @{ Authorization = "Bot $botToken" } -UseBasicParsing)
    $servers = @($servers | Where-Object { $_.id -and $_.name })
} catch {
    $status = $_.Exception.Response.StatusCode
    Write-Host "Discord guild lookup failed ($status)." -ForegroundColor Yellow
}
if ($servers.Count -eq 1) {
    $guild = [string]$servers[0].id
    Write-Host "Bot is installed in $($servers[0].name) ($guild)." -ForegroundColor Green
} elseif ($servers.Count -gt 1) {
    Write-Host 'The bot belongs to these servers:'
    for ($i = 0; $i -lt $servers.Count; $i++) {
        Write-Host "$($i+1). $($servers[$i].name) ($($servers[$i].id))"
    }
    $selection = Read-Host 'Enter the number of your NGP server'
    if ($selection -notmatch '^\d{1,3}$' -or [int]$selection -lt 1 -or [int]$selection -gt $servers.Count) {
        throw 'Invalid server selection.'
    }
    $guild = [string]$servers[([int]$selection)-1].id
}
if (-not $guild) {
    Write-Host 'If Discord already showed Success, do not invite the bot again.'
    Write-Host 'In Discord, enable Developer Mode, right-click NGP Mc, and Copy Server ID.'
    $guild = (Read-Host 'Paste the actual NGP Mc server ID (or Q to quit)').Trim()
    if ($guild -notmatch '^\d{17,20}$') { throw 'Cancelled or invalid server ID.' }
    try {
        $server = Invoke-RestMethod -Uri "https://discord.com/api/v10/guilds/$guild" -Headers @{ Authorization = "Bot $botToken" } -UseBasicParsing
        Write-Host "Verified $($server.name)." -ForegroundColor Green
    } catch {
        $status = $_.Exception.Response.StatusCode
        Write-Host "REST verification failed ($status). The bot will verify membership on the Gateway when it starts." -ForegroundColor Yellow
        $choice = Read-Host 'If the bot is visible in that server, type CONTINUE; otherwise press Enter to cancel'
        if ($choice -cne 'CONTINUE') { throw 'Cancelled before changing Worker secrets.' }
    }
}

Write-Host 'Checking Cloudflare login...'
& npx.cmd --yes wrangler whoami
if ($LASTEXITCODE -ne 0) {
    & npx.cmd --yes wrangler login
    Check-Exit 'Cloudflare login'
}
Write-Host "This will set the three Discord secrets on Worker '$worker'."
Write-Host 'Other Worker secrets and existing profiles are not changed.'
$confirm = Read-Host 'Type SETUP to continue (replaces an existing Discord bridge secret)'
if ($confirm -cne 'SETUP') { throw 'Cancelled without changing Worker secrets.' }

$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
$bridge = [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant()
[Array]::Clear($bytes, 0, $bytes.Length)

# Secrets go through stdin, not command arguments, Git or a temporary file.
$secrets = @{
    DISCORD_CLIENT_ID = $id
    DISCORD_CLIENT_SECRET = $clientSecret
    DISCORD_BRIDGE_SECRET = $bridge
} | ConvertTo-Json -Compress

try {
    $secrets | & npx.cmd --yes wrangler secret bulk --name $worker
    Check-Exit 'Cloudflare secret upload'
    $secrets = $null
    $clientSecret = $null

    $health = Invoke-RestMethod -Uri "$origin/api/account/features/discord-bridge" -Headers @{ Authorization = "Bearer $bridge" }
    if ($null -eq $health.PSObject.Properties['ids']) {
        throw 'The deployed Worker does not expose the presence bridge. Deploy the current main branch first.'
    }

    & npm.cmd install --prefix presence-bot
    Check-Exit 'Bot dependency installation'

    $env:DISCORD_BOT_TOKEN = $botToken
    $env:DISCORD_GUILD_ID = $guild
    $env:DISCORD_BRIDGE_SECRET = $bridge
    $env:NGP_ORIGIN = $origin

    Write-Host 'Starting the presence bot. Keep this window open.' -ForegroundColor Green
    Start-Process "$origin/admin/"
    Write-Host 'In Administration, connect Discord to activate the homepage card.'
    & npm.cmd start --prefix presence-bot
    Check-Exit 'Presence bot'
} finally {
    Remove-Item Env:DISCORD_BOT_TOKEN,Env:DISCORD_GUILD_ID,Env:DISCORD_BRIDGE_SECRET,Env:NGP_ORIGIN -ErrorAction SilentlyContinue
    $secrets = $null
    $clientSecret = $null
    $botToken = $null
    $bridge = $null
}
