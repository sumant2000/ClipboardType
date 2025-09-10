<#
  Simple Windows receiver for ClipboardType
  Usage (PowerShell as Admin recommended):
    powershell -ExecutionPolicy Bypass -File .\Receiver.ps1 -Port 8765 -Bind 0.0.0.0
  Then set mac app config to: http://<windows-ip>:8765/type

  Notes:
  - Binding to 0.0.0.0 uses http://+:PORT/ which may require URL ACL reservation.
  - The script will attempt to add URL ACL and a firewall rule if run as Administrator.
  - If not admin, run these manually in elevated PowerShell:
      netsh http add urlacl url=http://+:8765/ user=Everyone
      New-NetFirewallRule -DisplayName "ClipboardType Receiver 8765" -Direction Inbound -Protocol TCP -LocalPort 8765 -Action Allow
#>

param(
  [int]$Port = 8765,
  [string]$Bind = '*',
  [Alias('HostName')][string]$HostName
)

if ($HostName) { $Bind = $HostName }

Add-Type -AssemblyName System.Web
$listener = New-Object System.Net.HttpListener

if ($Bind -eq '*' -or $Bind -eq '0.0.0.0') {
  $prefix = "http://+:$Port/"
} else {
  $prefix = "http://$Bind:$Port/"
}

# Try to ensure URL ACL and firewall if admin
function Test-IsAdmin { $id = [Security.Principal.WindowsIdentity]::GetCurrent(); $p = New-Object Security.Principal.WindowsPrincipal($id); return $p.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator) }
function Ensure-UrlAcl($pfx) {
  try {
    Start-Process -FilePath netsh -ArgumentList @('http','add','urlacl',"url=$pfx",'user=Everyone') -WindowStyle Hidden -Wait -Verb RunAs | Out-Null
  } catch { }
}
function Ensure-Firewall($port) {
  try {
    if (Get-Command New-NetFirewallRule -ErrorAction SilentlyContinue) {
      New-NetFirewallRule -DisplayName "ClipboardType Receiver $port" -Direction Inbound -Protocol TCP -LocalPort $port -Action Allow -ErrorAction SilentlyContinue | Out-Null
    } else {
      Start-Process -FilePath netsh -ArgumentList @('advfirewall','firewall','add','rule',"name=ClipboardType Receiver $port",'dir=in','action=allow','protocol=TCP',"localport=$port") -WindowStyle Hidden -Wait -Verb RunAs | Out-Null
    }
  } catch { }
}

if (Test-IsAdmin) {
  if ($prefix -like 'http://+:*') { Ensure-UrlAcl $prefix }
  Ensure-Firewall $Port
}

$listener.Prefixes.Add($prefix)
try {
  $listener.Start()
} catch {
  Write-Warning "Failed to start listener on $prefix. If access denied, run PowerShell as Administrator and execute:\n  netsh http add urlacl url=$prefix user=Everyone\n  New-NetFirewallRule -DisplayName 'ClipboardType Receiver $Port' -Direction Inbound -Protocol TCP -LocalPort $Port -Action Allow"
  throw
}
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
  $remote = $req.RemoteEndPoint.Address.ToString()
  Write-Host "Request from $remote: $($req.HttpMethod) $($req.Url.AbsolutePath)"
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
