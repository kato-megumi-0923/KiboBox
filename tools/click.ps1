param(
  [int]$X,
  [int]$Y,
  [string]$Process = "KogyokuBox"
)
$ErrorActionPreference = "Stop"
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win32Click {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int t, bool repaint);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int t, uint flags);
  [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT rect);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
  public struct RECT { public int Left, Top, Right, Bottom; }
}
"@
$proc = Get-Process -Name $Process -ErrorAction Stop | Where-Object { $_.MainWindowHandle -ne 0 } | Select-Object -First 1
[Win32Click]::SetProcessDPIAware() | Out-Null
$rect = New-Object Win32Click+RECT
[Win32Click]::GetWindowRect($proc.MainWindowHandle, [ref]$rect) | Out-Null
$w = $rect.Right - $rect.Left
$h = $rect.Bottom - $rect.Top
[Win32Click]::MoveWindow($proc.MainWindowHandle, 20, 20, $w, $h, $true) | Out-Null
# 只 SetForegroundWindow 对自绘标题栏的窗口不管用，先顶到最前，否则点击会落到桌面或别的窗口上。
[Win32Click]::SetWindowPos($proc.MainWindowHandle, [IntPtr](-1), 20, 20, $w, $h, 0x0040) | Out-Null
Start-Sleep -Milliseconds 300
$rect = New-Object Win32Click+RECT
[Win32Click]::GetWindowRect($proc.MainWindowHandle, [ref]$rect) | Out-Null
$px = $rect.Left + $X
$py = $rect.Top + $Y
[Win32Click]::SetForegroundWindow($proc.MainWindowHandle) | Out-Null
Start-Sleep -Milliseconds 250
[Win32Click]::SetCursorPos($px, $py) | Out-Null
Start-Sleep -Milliseconds 250
[Win32Click]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 120
[Win32Click]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 400
"clicked $px,$py"
