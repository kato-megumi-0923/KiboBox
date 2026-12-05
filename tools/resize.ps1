param(
  [int]$Width = 1000,
  [int]$Height = 680,
  [string]$Process = "KogyokuBox"
)
$ErrorActionPreference = "Stop"
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Size {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int t, bool repaint);
}
"@
[Win32Size]::SetProcessDPIAware() | Out-Null
$proc = Get-Process -Name $Process -ErrorAction Stop | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
[Win32Size]::MoveWindow($proc.MainWindowHandle, 20, 20, $Width, $Height, $true) | Out-Null
Start-Sleep -Milliseconds 800
"resized to $Width x $Height"
