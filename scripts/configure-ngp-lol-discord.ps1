# Configure the new Worker without changing the old Worker or its database.
$ErrorActionPreference = 'Stop'
$worker = 'ngp-lol'
$origin = 'https://ngp-lol.nicholasgameproductions.workers.dev'
$state = Join-Path $env:LOCALAPPDATA 'NGP Hub'
function Read-Key($name,$prompt) {
    $file = Join-Path $state $name
    if (Test-Path -LiteralPath $file) {
        $secure = (Get-Content -LiteralPath $file -Raw).Trim() | ConvertTo-SecureString
    } else { $secure = Read-Host $prompt -AsSecureString }
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $secure.Dispose() }
}
$redirect = "$origin/api/account/features/discord-callback"
Write-Host "Register this redirect on the existing Discord application: $redirect"
Set-Clipboard -Value $redirect
Start-Process 'https://discord.com/developers/applications/1580641756930773085/oauth2'
if ((Read-Host 'After saving the redirect, type CONTINUE').Trim() -ne 'CONTINUE') { return }

# Read the destination's secret names only. Never retrieve or print values.
$raw = & npx.cmd --yes wrangler secret list --name $worker --format json
if ($LASTEXITCODE -ne 0) { throw 'Could not list secrets for ngp-lol. Check Cloudflare login and Worker name.' }
$names = @((($raw -join "`n") | ConvertFrom-Json) | ForEach-Object { $_.name })
$missing = @{}
if ('DISCORD_CLIENT_ID' -notin $names) { $missing['DISCORD_CLIENT_ID'] = '1580641756930773085' }
if ('DISCORD_CLIENT_SECRET' -notin $names) { $missing['DISCORD_CLIENT_SECRET'] = Read-Key 'discord-oauth.dpapi' 'Existing OAuth2 client secret (hidden)' }
if ('DISCORD_BOT_TOKEN' -notin $names) { $missing['DISCORD_BOT_TOKEN'] = Read-Key 'discord-bot.dpapi' 'Existing Discord bot token (hidden)' }
if ('DISCORD_BRIDGE_SECRET' -notin $names) { $missing['DISCORD_BRIDGE_SECRET'] = Read-Key 'discord-bridge.dpapi' 'Existing bridge secret (hidden)' }
try {
    if ($missing.Count) {
        foreach ($name in $missing.Keys) {
            if ([string]::IsNullOrWhiteSpace($missing[$name])) { throw "Missing value for $name." }
        }
        Write-Host "Will add missing secrets to ngp-lol: $($missing.Keys -join ', ')"
        if ((Read-Host 'Type SETUP to add only those missing secrets').Trim() -ne 'SETUP') { return }
        $missing | ConvertTo-Json -Compress | & npx.cmd --yes wrangler secret bulk --name $worker
        if ($LASTEXITCODE -ne 0) { throw 'Secret upload failed.' }
    } else { Write-Host 'All four Discord secrets already exist on ngp-lol.' }
    Write-Host "Check https://nicholasgp.lol/api/discord/health after the current GitHub deployment is active."
    Start-Process "https://nicholasgp.lol/api/discord/health"
} finally { $missing.Clear() }
