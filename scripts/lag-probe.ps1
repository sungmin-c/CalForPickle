# CalForPickle lag probe. Run while the app is running, reproduce the lag, then press Ctrl+C.
# Log: Desktop\lag-probe.txt. "STALL" = the app's main thread (runs the system mouse hook) stopped answering.
Add-Type @"
using System; using System.Runtime.InteropServices; using System.Text;
public static class P {
  public delegate bool E(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(E f, IntPtr l);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
  [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeoutW(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint ms, out IntPtr r);
  public static IntPtr Find(uint pid) { IntPtr best = IntPtr.Zero; var n = new System.Collections.Generic.Dictionary<uint,int>(); uint top = 0;
    EnumWindows((h, l) => { uint p; uint t = GetWindowThreadProcessId(h, out p); if (p == pid) { n[t] = n.ContainsKey(t) ? n[t] + 1 : 1; if (top == 0 || n[t] > n[top]) { top = t; best = h; } } return true; }, IntPtr.Zero);
    return best; }
}
"@
$app = Get-Process calforpickle -ErrorAction Stop | Select-Object -First 1
$h = [P]::Find([uint32]$app.Id)
$log = Join-Path ([Environment]::GetFolderPath('Desktop')) 'lag-probe.txt'
"start $(Get-Date -Format 'HH:mm:ss.fff') pid=$($app.Id) cpus=$([Environment]::ProcessorCount)" | Tee-Object $log
$sw = [Diagnostics.Stopwatch]::StartNew(); $next = 0; $prev = @{}
while ($true) {
  $a = $sw.ElapsedMilliseconds; $r = [IntPtr]::Zero
  [void][P]::SendMessageTimeoutW($h, 0, [IntPtr]::Zero, [IntPtr]::Zero, 0, 10000, [ref]$r)
  $d = $sw.ElapsedMilliseconds - $a
  if ($d -gt 50) { "$(Get-Date -Format 'HH:mm:ss.fff') STALL $d ms" | Tee-Object $log -Append }
  if ($sw.ElapsedMilliseconds -ge $next) {
    $next = $sw.ElapsedMilliseconds + 1000
    $ps = Get-Process calforpickle, msedgewebview2 -ErrorAction SilentlyContinue
    $cpu = 0; foreach ($p in $ps) { if ($prev.ContainsKey($p.Id)) { $cpu += $p.TotalProcessorTime.TotalMilliseconds - $prev[$p.Id] }; $prev[$p.Id] = $p.TotalProcessorTime.TotalMilliseconds }
    $mem = [math]::Round(($ps | Measure-Object WorkingSet64 -Sum).Sum / 1MB)
    $free = [math]::Round((Get-CimInstance Win32_OperatingSystem -Property FreePhysicalMemory).FreePhysicalMemory / 1KB)
    "$(Get-Date -Format 'HH:mm:ss.fff') cpu=$([math]::Round($cpu))ms/s mem=${mem}MB freeRAM=${free}MB" | Add-Content $log
  }
  Start-Sleep -Milliseconds 10
}
