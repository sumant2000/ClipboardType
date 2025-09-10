# Simple Windows receiver for ClipboardType
# Usage (PowerShell as Admin or with proper execution policy):
#   powershell -ExecutionPolicy Bypass -File .\Receiver.ps1 -Port 8765
# Then set mac app config to: http://<windows-ip>:8765/type
param(
  [int]$Port = 8765
)
Add-Type -AssemblyName System.Web
$listener = New-Object System.Net.HttpListener
$prefix = "http://+:$Port/"
$listener.Prefixes.Add($prefix)
$listener.Start()
Write-Host "Receiver listening on $prefix"

function Type-Keys($text) {
  # Use WScript.Shell SendKeys on Windows
  $shell = New-Object -ComObject WScript.Shell
  $text.ToCharArray() | ForEach-Object {
    $c = $_
    switch ($c) {
      "{" { $shell.SendKeys("{{}") }
      "}" { $shell.SendKeys("{}}"); }
      "(" { $shell.SendKeys("(") }
      ")" { $shell.SendKeys(")") }
      "^" { $shell.SendKeys("{^}") }
      "%" { $shell.SendKeys("{%}") }
      "~" { $shell.SendKeys("{~}") }
      "+" { $shell.SendKeys("{+}") }
      "[" { $shell.SendKeys("[") }
      "]" { $shell.SendKeys("]") }
      "\n" { $shell.SendKeys("{ENTER}") }
      "\t" { $shell.SendKeys("{TAB}") }
      default { $shell.SendKeys($c) }
    }
    Start-Sleep -Milliseconds (Get-Random -Minimum 40 -Maximum 120)
  }
}

while ($true) {
  $context = $listener.GetContext()
  $req = $context.Request
  $res = $context.Response
  if ($req.HttpMethod -eq 'POST' -and $req.Url.AbsolutePath -eq '/type') {
    $reader = New-Object IO.StreamReader($req.InputStream, $req.ContentEncoding)
    $body = $reader.ReadToEnd()
    $reader.Close()
    try {
      $json = [System.Web.Script.Serialization.JavaScriptSerializer]::new().DeserializeObject($body)
      $txt = $json['text']
      if (-not [string]::IsNullOrEmpty($txt)) {
        Type-Keys $txt
        $bytes = [Text.Encoding]::UTF8.GetBytes('{"ok":true}')
        $res.StatusCode = 200
        $res.OutputStream.Write($bytes, 0, $bytes.Length)
      } else {
        $res.StatusCode = 400
      }
    } catch {
      $res.StatusCode = 500
    }
  } else {
    $res.StatusCode = 404
  }
  $res.Close()
}
