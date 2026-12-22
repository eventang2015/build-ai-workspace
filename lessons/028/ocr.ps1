# Optional lab for Windows PowerShell 5.1 with an installed Chinese OCR language.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Storage.StorageFile, Windows.Storage, ContentType=WindowsRuntime]
$null = [Windows.Data.Pdf.PdfDocument, Windows.Data.Pdf, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.BitmapDecoder, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Graphics.Imaging.SoftwareBitmap, Windows.Graphics.Imaging, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrEngine, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Media.Ocr.OcrResult, Windows.Foundation, ContentType=WindowsRuntime]
$null = [Windows.Storage.Streams.InMemoryRandomAccessStream, Windows.Storage.Streams, ContentType=WindowsRuntime]
function Wait-WinOperation($Operation, [Type]$ResultType) {
  $method = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and $_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
      $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
  } | Select-Object -First 1
  $task = $method.MakeGenericMethod($ResultType).Invoke($null,@($Operation))
  $task.GetAwaiter().GetResult()
}

$lang = [Windows.Media.Ocr.OcrEngine]::AvailableRecognizerLanguages |
  Where-Object { $_.LanguageTag -like 'zh-Hans*' } | Select-Object -First 1
if (!$lang) { throw 'Requires an existing zh-Hans OCR language.' }
$engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromLanguage($lang)
$path = (Resolve-Path "$PSScriptRoot/samples/scan.pdf").Path
$file = Wait-WinOperation ([Windows.Storage.StorageFile]::GetFileFromPathAsync($path)) ([Windows.Storage.StorageFile])
$pdf = Wait-WinOperation ([Windows.Data.Pdf.PdfDocument]::LoadFromFileAsync($file)) ([Windows.Data.Pdf.PdfDocument])
$rows = for ($i=0; $i -lt $pdf.PageCount; $i++) {
  $page = $pdf.GetPage($i)
  $stream = [Windows.Storage.Streams.InMemoryRandomAccessStream]::new()
  try {
    $action = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and !$_.IsGenericMethod -and $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncAction'
    } | Select-Object -First 1
    $null = $action.Invoke($null,@($page.RenderToStreamAsync($stream))).GetAwaiter().GetResult()
    $stream.Seek(0)
    $decoder = Wait-WinOperation ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder])
    $bitmap = Wait-WinOperation ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap])
    try {
      $result = Wait-WinOperation ($engine.RecognizeAsync($bitmap)) ([Windows.Media.Ocr.OcrResult])
      [ordered]@{page=$i+1; language=$lang.LanguageTag; width=$bitmap.PixelWidth; height=$bitmap.PixelHeight; text=$result.Text}
    } finally { $bitmap.Dispose() }
  } finally { $stream.Dispose(); $page.Dispose() }
}
$dir = [IO.Directory]::CreateDirectory((Join-Path $PSScriptRoot '../../.local'))
[IO.File]::WriteAllText((Join-Path $dir.FullName 'ocr.json'),(ConvertTo-Json -InputObject @($rows)))
Write-Output 'Review .local/ocr.json before any use.'
