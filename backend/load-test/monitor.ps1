# Samples system, API (node), MongoDB (mongod) and k6 resource use every
# $IntervalSec seconds into a CSV until load-test/.run/stop-monitor exists.
# Also prints a WARN line when the laptop approaches its limits, so a stage can
# be stopped safely instead of forcing more load.
param([string]$Out = "$PSScriptRoot\results\resources.csv", [int]$IntervalSec = 5)
$ErrorActionPreference = 'SilentlyContinue'
$run = Join-Path $PSScriptRoot '.run'
$stop = Join-Path $run 'stop-monitor'
Remove-Item $stop -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Force (Split-Path $Out) | Out-Null
$cores = [Environment]::ProcessorCount
$apiPid = [int](Get-Content (Join-Path $run 'api.pid'))
"time,sys_cpu_pct,free_mem_mb,api_cpu_pct,api_ws_mb,api_handles,mongod_cpu_pct,mongod_ws_mb,k6_cpu_pct,k6_ws_mb" | Set-Content $Out -Encoding utf8
$prev = @{}
function CpuPct($name, $proc, $dt) {
  if (-not $proc) { return '' }
  $t = ($proc | Measure-Object -Property TotalProcessorTime -Sum).Sum
  $cur = if ($t -is [TimeSpan]) { $t.TotalSeconds } else { ($proc | ForEach-Object { $_.TotalProcessorTime.TotalSeconds } | Measure-Object -Sum).Sum }
  $pct = ''
  if ($prev.ContainsKey($name)) { $pct = [math]::Round(100 * ($cur - $prev[$name]) / ($dt * $cores), 1) }
  $prev[$name] = $cur
  return $pct
}
$last = Get-Date
$hot = 0
while (-not (Test-Path $stop)) {
  Start-Sleep -Seconds $IntervalSec
  $now = Get-Date; $dt = ($now - $last).TotalSeconds; $last = $now
  $sys = [math]::Round((Get-Counter '\Processor(_Total)\% Processor Time' -SampleInterval 1 -MaxSamples 1).CounterSamples[0].CookedValue, 1)
  $free = [math]::Round((Get-CimInstance Win32_OperatingSystem).FreePhysicalMemory / 1024)
  $api = Get-Process -Id $apiPid
  $mongo = Get-Process -Name mongod
  $k6 = Get-Process -Name k6
  $line = @(
    $now.ToString('o'), $sys, $free,
    (CpuPct 'api' $api $dt), $(if ($api) { [math]::Round($api.WorkingSet64 / 1MB) } else { '' }), $(if ($api) { $api.HandleCount } else { '' }),
    $(try { [math]::Round((Get-Counter '\Process(mongod)\% Processor Time' -SampleInterval 1 -MaxSamples 1 -ErrorAction Stop).CounterSamples[0].CookedValue / $cores, 1) } catch { '' }), $(if ($mongo) { [math]::Round(($mongo | Measure-Object WorkingSet64 -Sum).Sum / 1MB) } else { '' }),
    (CpuPct 'k6' $k6 $dt), $(if ($k6) { [math]::Round(($k6 | Measure-Object WorkingSet64 -Sum).Sum / 1MB) } else { '' })
  ) -join ','
  Add-Content $Out $line
  if ($sys -ge 95 -or $free -lt 1200) { $hot++ } else { $hot = 0 }
  if ($hot -ge 6) { Write-Output "WARN $($now.ToString('T')) resource limit: sys_cpu=$sys% free_mem=${free}MB for 30s"; $hot = 0 }
}
