# Finds when each word is said in the home page's recordings, with the recogniser that comes with
# Windows. The second of three steps, after record.mjs; docs/website.md has them all.
#   pwsh scripts/site-voices/align.ps1 <work folder>
param([Parameter(Mandatory)][string]$Work)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$heard = Get-Content (Join-Path $Work 'heard.json') -Raw -Encoding UTF8 | ConvertFrom-Json -AsHashtable
$found = $heard.Keys | Sort-Object | ForEach-Object -ThrottleLimit 4 -Parallel {
  Add-Type -AssemblyName System.Speech
  $name = $_
  $british = [Globalization.CultureInfo]'en-GB'
  $recogniser = [System.Speech.Recognition.SpeechRecognitionEngine]::new($british)
  try {
    $recogniser.InitialSilenceTimeout = [TimeSpan]::Zero
    $recogniser.BabbleTimeout = [TimeSpan]::Zero
    $recogniser.EndSilenceTimeout = [TimeSpan]::FromSeconds(4)
    $recogniser.EndSilenceTimeoutAmbiguous = [TimeSpan]::FromSeconds(4)
    $recogniser.UpdateRecognizerSetting('CFGConfidenceRejectionThreshold', 0)
    # It's told what is said, so all it has to work out is when.
    $words = (($using:heard)[$name] -replace "[^\p{L}\p{N}' ]", ' ' -replace '\s+', ' ').Trim()
    $grammar = [System.Speech.Recognition.GrammarBuilder]::new()
    $grammar.Culture = $british
    $grammar.Append($words)
    $recogniser.LoadGrammar([System.Speech.Recognition.Grammar]::new($grammar))
    $recogniser.SetInputToWaveFile((Join-Path $using:Work "wav16/$name.wav"))
    $result = $recogniser.Recognize()
    if (-not $result) { return @{ name = $name; sure = 0 } }
    $start = $result.Audio.AudioPosition
    $times = foreach ($word in $result.Words) {
      $audio = $result.GetAudioForWordRange($word, $word)
      , @([math]::Round(($start + $audio.AudioPosition).TotalSeconds, 3), [math]::Round(($start + $audio.AudioPosition + $audio.Duration).TotalSeconds, 3))
    }
    @{ name = $name; sure = [math]::Round($result.Confidence, 2); times = @($times) }
  } finally { $recogniser.Dispose() }
}
$all = [ordered]@{}
foreach ($line in $found | Sort-Object { $_.name }) {
  if ($line.sure -lt 0.6) { "Listen to $($line.name): the recogniser is only $($line.sure) sure" }
  if ($line.times) { $all[$line.name] = $line.times }
}
$all | ConvertTo-Json -Depth 5 -Compress | Set-Content (Join-Path $Work 'times.json') -Encoding utf8
"$($all.Count) of $($heard.Count) recordings timed"
