<#
.SYNOPSIS
  Gera dist/dtext.js e dist/dtext.css juntando os arquivos de src/ na ordem de src/files.json.

.PARAMETER Minify
  Também gera dist/dtext.min.js e dist/dtext.min.css usando esbuild via npx
  (precisa do Node.js; na primeira vez o npx baixa o pacote esbuild do npm).

.EXAMPLE
  .\build.ps1
  .\build.ps1 -Minify
#>
param(
    [switch]$Minify
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$src = Join-Path $root 'src'
$dist = Join-Path $root 'dist'
$utf8 = New-Object System.Text.UTF8Encoding($false)

$manifest = Get-Content (Join-Path $src 'files.json') -Raw -Encoding UTF8 | ConvertFrom-Json
$version = (Select-String -Path (Join-Path $src 'core/dtext.js') -Pattern "version:\s*'([^']+)'").Matches[0].Groups[1].Value
$banner = "/*! DText v$version | idealizado por Danilo Tomaz | MIT | gerado em $(Get-Date -Format 'yyyy-MM-dd HH:mm') */`n"

if (-not (Test-Path $dist)) {
    New-Item -ItemType Directory -Path $dist | Out-Null
}

function Join-Files($list, $separator) {
    $parts = foreach ($file in $list) {
        $path = Join-Path $src $file
        if (-not (Test-Path $path)) {
            throw "Arquivo listado em files.json não encontrado: $file"
        }
        "/* ---- $file ---- */`n" + [System.IO.File]::ReadAllText($path, $utf8).TrimEnd()
    }
    return $banner + ($parts -join $separator) + "`n"
}

$jsOut = Join-Path $dist 'dtext.js'
$cssOut = Join-Path $dist 'dtext.css'

[System.IO.File]::WriteAllText($jsOut, (Join-Files $manifest.js ";`n`n"), $utf8)
[System.IO.File]::WriteAllText($cssOut, (Join-Files $manifest.css "`n`n"), $utf8)

Write-Host "Gerado: dist/dtext.js  ($([math]::Round((Get-Item $jsOut).Length / 1KB, 1)) KB)"
Write-Host "Gerado: dist/dtext.css ($([math]::Round((Get-Item $cssOut).Length / 1KB, 1)) KB)"

# visualizador de galerias para o site público (arquivo independente, sem o editor)
$galleryOut = Join-Path $dist 'dtext-gallery.js'
[System.IO.File]::WriteAllText($galleryOut, $banner + [System.IO.File]::ReadAllText((Join-Path $src 'public/gallery-viewer.js'), $utf8), $utf8)
Write-Host "Gerado: dist/dtext-gallery.js ($([math]::Round((Get-Item $galleryOut).Length / 1KB, 1)) KB) - incluir no site"

if ($Minify) {
    if (-not (Get-Command npx -ErrorAction SilentlyContinue)) {
        throw 'npx não encontrado. Instale o Node.js para usar -Minify.'
    }
    & npx --yes esbuild $jsOut --minify --legal-comments=inline --target=es2018 "--outfile=$(Join-Path $dist 'dtext.min.js')"
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao minificar o JS.' }
    & npx --yes esbuild $cssOut --minify "--outfile=$(Join-Path $dist 'dtext.min.css')"
    if ($LASTEXITCODE -ne 0) { throw 'Falha ao minificar o CSS.' }
    Write-Host 'Gerado: dist/dtext.min.js e dist/dtext.min.css'
}
