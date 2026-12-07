param(
    [Parameter(Mandatory)][string] $OutputApk,
    [Parameter(Mandatory)][string] $Keystore,
    [string] $AndroidSdk = $env:ANDROID_HOME
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
if (-not $AndroidSdk) { $AndroidSdk = $env:ANDROID_SDK_ROOT }
if (-not $AndroidSdk) { $AndroidSdk = Join-Path $env:LOCALAPPDATA 'Android/Sdk' }
if (-not $env:PROPERTY_APK_KEY_PASSWORD) { throw 'Set PROPERTY_APK_KEY_PASSWORD for the Android signing key.' }

$tools = Join-Path $AndroidSdk 'build-tools/35.0.0'
$androidJar = Join-Path $AndroidSdk 'platforms/android-35/android.jar'
$root = $PSScriptRoot
$work = Join-Path $root '.build/apk'
$classes = Join-Path $work 'classes'
$dex = Join-Path $work 'dex'
New-Item -ItemType Directory -Force $classes,$dex | Out-Null
$resources = Join-Path $work 'resources.zip'
$javaJar = Join-Path $work 'classes.jar'
$unsigned = Join-Path $work 'unsigned.apk'
$aligned = Join-Path $work 'aligned.apk'
$manifest = Join-Path $root 'AndroidManifest.xml'

& (Join-Path $root 'test.ps1')
& (Join-Path $tools 'aapt2.exe') compile --dir (Join-Path $root 'res') -o $resources
& (Join-Path $tools 'aapt2.exe') link -I $androidJar --manifest $manifest -o $unsigned $resources
$sources = Get-ChildItem -LiteralPath (Join-Path $root 'src/in/miolo/propertymanager') -Filter '*.java' | Select-Object -ExpandProperty FullName
javac --release 8 -cp $androidJar -d $classes @sources
jar --create --file $javaJar -C $classes .
& (Join-Path $tools 'd8.bat') --release --min-api 26 --lib $androidJar --output $dex $javaJar
$archive = [IO.Compression.ZipFile]::Open($unsigned, [IO.Compression.ZipArchiveMode]::Update)
try {
    $entry = [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $dex 'classes.dex'), 'classes.dex')
} finally {
    $archive.Dispose()
}

& (Join-Path $tools 'zipalign.exe') -f 4 $unsigned $aligned
& (Join-Path $tools 'apksigner.bat') sign --ks $Keystore --ks-key-alias property-manager --ks-pass env:PROPERTY_APK_KEY_PASSWORD --v4-signing-enabled false --out $OutputApk $aligned
& (Join-Path $tools 'apksigner.bat') verify --verbose --print-certs $OutputApk
& (Join-Path $tools 'zipalign.exe') -c 4 $OutputApk
& (Join-Path $tools 'aapt2.exe') dump badging $OutputApk
