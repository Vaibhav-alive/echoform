# Controls Spotify through Windows media sessions. Reads one command per line, answers one JSON line.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$asTask = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' } | Select-Object -First 1
function Await($op, $type) { $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op)); $task.Wait() | Out-Null; $task.Result }
$manager = Await ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
while ($null -ne ($line = [Console]::In.ReadLine())) {
  try {
    $s = $manager.GetSessions() | Where-Object { $_.SourceAppUserModelId -like '*Spotify*' } | Select-Object -First 1
    if ($null -eq $s) { [Console]::Out.WriteLine('null'); continue }
    $word = $line.Split(' ')
    $info = $s.GetPlaybackInfo()
    switch ($word[0]) {
      'toggle' { $null = Await ($s.TryTogglePlayPauseAsync()) ([bool]) }
      'next' { $null = Await ($s.TrySkipNextAsync()) ([bool]) }
      'prev' { $null = Await ($s.TrySkipPreviousAsync()) ([bool]) }
      'shuffle' { $null = Await ($s.TryChangeShuffleActiveAsync(-not [bool]$info.IsShuffleActive)) ([bool]) }
      'repeat' {
        $mode = @{ 'None' = 'List'; 'List' = 'Track'; 'Track' = 'None' }["$($info.AutoRepeatMode)"]
        if ($mode) { $null = Await ($s.TryChangeAutoRepeatModeAsync([Windows.Media.MediaPlaybackAutoRepeatMode]$mode)) ([bool]) }
      }
      'seek' { $null = Await ($s.TryChangePlaybackPositionAsync([long]$word[1] * 10000)) ([bool]) }
    }
    if ($word[0] -ne 'state') { Start-Sleep -Milliseconds 150 }
    $info = $s.GetPlaybackInfo()
    $out = @{ playing = "$($info.PlaybackStatus)" -eq 'Playing'; shuffle = [bool]$info.IsShuffleActive; repeat = "$($info.AutoRepeatMode)" }
    [Console]::Out.WriteLine(($out | ConvertTo-Json -Compress))
  } catch { [Console]::Out.WriteLine('null') }
}
