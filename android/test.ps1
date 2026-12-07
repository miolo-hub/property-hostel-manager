$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true
$testBuild = Join-Path $PSScriptRoot '.build/test'
New-Item -ItemType Directory -Force $testBuild | Out-Null
$originSource = Join-Path $PSScriptRoot 'src/in/miolo/propertymanager/HostedOrigin.java'
$testSource = Join-Path $PSScriptRoot 'test/HostedOriginTest.java'
javac --release 8 -d $testBuild $originSource $testSource
java -cp $testBuild in.miolo.propertymanager.HostedOriginTest
