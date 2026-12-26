<#
.SYNOPSIS
  Runs a command inside a Windows Job Object so it cannot take over the PC.

.DESCRIPTION
  The process and everything it spawns are capped at a share of total CPU, a memory ceiling,
  below-normal priority, and a wall-clock timeout. The job is created with kill-on-close, so if this
  wrapper exits or is killed for any reason, Windows terminates the whole process tree.

.EXAMPLE
  powershell -NoProfile -File tools\run_limited.ps1 -CpuPercent 50 -MemoryGB 8 -TimeoutSec 900 -CommandLine 'dotnet shiptool.dll scan out.tsv'
#>
param(
    [Parameter(Mandatory = $true)][string]$CommandLine,
    [int]$CpuPercent = 50,
    [double]$MemoryGB = 8,
    [int]$TimeoutSec = 900
)

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;

public static class LimitedRunner
{
    [StructLayout(LayoutKind.Sequential)] struct IO_COUNTERS { public ulong a, b, c, d, e, f; }
    [StructLayout(LayoutKind.Sequential)] struct BASIC_LIMIT
    {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit;
        public uint LimitFlags;
        public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
        public uint ActiveProcessLimit;
        public UIntPtr Affinity;
        public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)] struct EXTENDED_LIMIT
    {
        public BASIC_LIMIT Basic;
        public IO_COUNTERS Io;
        public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
    }
    [StructLayout(LayoutKind.Sequential)] struct CPU_RATE { public uint ControlFlags; public uint CpuRate; }
    [StructLayout(LayoutKind.Sequential)] struct BASIC_ACCOUNTING
    {
        public long TotalUserTime, TotalKernelTime, ThisPeriodTotalUserTime, ThisPeriodTotalKernelTime;
        public uint TotalPageFaultCount, TotalProcesses, ActiveProcesses, TotalTerminatedProcesses;
    }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)] struct STARTUPINFO
    {
        public int cb; public string lpReserved, lpDesktop, lpTitle;
        public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
        public short wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
    }
    [StructLayout(LayoutKind.Sequential)] struct PROCESS_INFORMATION { public IntPtr hProcess, hThread; public int dwProcessId, dwThreadId; }

    [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr a, string name);
    [DllImport("kernel32", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int cls, ref EXTENDED_LIMIT info, int len);
    [DllImport("kernel32", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int cls, ref CPU_RATE info, int len);
    [DllImport("kernel32", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr job, int cls, out BASIC_ACCOUNTING info, int len, IntPtr ret);
    [DllImport("kernel32", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr proc);
    [DllImport("kernel32", SetLastError = true)] static extern bool TerminateJobObject(IntPtr job, uint code);
    [DllImport("kernel32", SetLastError = true, CharSet = CharSet.Unicode)] static extern bool CreateProcess(string app, System.Text.StringBuilder cmd, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr env, string dir, ref STARTUPINFO si, out PROCESS_INFORMATION pi);
    [DllImport("kernel32")] static extern uint ResumeThread(IntPtr t);
    [DllImport("kernel32")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32")] static extern bool GetExitCodeProcess(IntPtr p, out uint code);
    [DllImport("kernel32")] static extern IntPtr GetStdHandle(int n);
    [DllImport("kernel32")] static extern bool CloseHandle(IntPtr h);

    const uint KILL_ON_JOB_CLOSE = 0x2000, JOB_MEMORY = 0x200, PRIORITY_CLASS = 0x20, BELOW_NORMAL = 0x4000;
    const uint CREATE_SUSPENDED = 0x4, STARTF_USESTDHANDLES = 0x100;

    public static int Run(string commandLine, int cpuPercent, double memoryGB, int timeoutSec, string dir)
    {
        IntPtr job = CreateJobObject(IntPtr.Zero, null);
        if (job == IntPtr.Zero) throw new Exception("CreateJobObject failed: " + Marshal.GetLastWin32Error());

        var lim = new EXTENDED_LIMIT();
        lim.Basic.LimitFlags = KILL_ON_JOB_CLOSE | JOB_MEMORY | PRIORITY_CLASS;
        lim.Basic.PriorityClass = BELOW_NORMAL;
        lim.JobMemoryLimit = new UIntPtr((ulong)(memoryGB * 1024 * 1024 * 1024));
        if (!SetInformationJobObject(job, 9, ref lim, Marshal.SizeOf(typeof(EXTENDED_LIMIT))))
            throw new Exception("job limits failed: " + Marshal.GetLastWin32Error());

        // Hard cap on the job's share of all CPUs combined (units of 1/100 percent).
        var cpu = new CPU_RATE { ControlFlags = 0x1 | 0x4, CpuRate = (uint)(Math.Max(1, Math.Min(100, cpuPercent)) * 100) };
        if (!SetInformationJobObject(job, 15, ref cpu, Marshal.SizeOf(typeof(CPU_RATE))))
            throw new Exception("CPU cap failed: " + Marshal.GetLastWin32Error());

        // Start suspended and join the job before the first instruction runs, so no child can escape the limits.
        var si = new STARTUPINFO { cb = Marshal.SizeOf(typeof(STARTUPINFO)), dwFlags = (int)STARTF_USESTDHANDLES,
            hStdInput = GetStdHandle(-10), hStdOutput = GetStdHandle(-11), hStdError = GetStdHandle(-12) };
        PROCESS_INFORMATION pi;
        if (!CreateProcess(null, new System.Text.StringBuilder(commandLine), IntPtr.Zero, IntPtr.Zero, true, CREATE_SUSPENDED, IntPtr.Zero, dir, ref si, out pi))
            throw new Exception("CreateProcess failed: " + Marshal.GetLastWin32Error());
        if (!AssignProcessToJobObject(job, pi.hProcess))
        {
            TerminateJobObject(job, 1);
            throw new Exception("AssignProcessToJobObject failed: " + Marshal.GetLastWin32Error());
        }
        ResumeThread(pi.hThread);

        var sw = System.Diagnostics.Stopwatch.StartNew();
        bool timedOut = WaitForSingleObject(pi.hProcess, (uint)timeoutSec * 1000) != 0;
        if (timedOut) TerminateJobObject(job, 0xDEAD);
        uint code; GetExitCodeProcess(pi.hProcess, out code);

        BASIC_ACCOUNTING acct;
        QueryInformationJobObject(job, 1, out acct, Marshal.SizeOf(typeof(BASIC_ACCOUNTING)), IntPtr.Zero);
        double cpuSec = (acct.TotalUserTime + acct.TotalKernelTime) / 1e7;
        Console.Error.WriteLine(string.Format("[run_limited] {0} after {1:F1}s, CPU {2:F1}s ({3:F0}% of all cores), {4} process(es), exit {5}",
            timedOut ? "TIMED OUT, killed" : "finished", sw.Elapsed.TotalSeconds, cpuSec,
            100.0 * cpuSec / Math.Max(0.1, sw.Elapsed.TotalSeconds) / Environment.ProcessorCount, acct.TotalProcesses, code));

        CloseHandle(pi.hThread); CloseHandle(pi.hProcess);
        CloseHandle(job);   // kill-on-close: anything still alive in the job dies here
        return timedOut ? 124 : (int)code;
    }
}
'@

exit [LimitedRunner]::Run($CommandLine, $CpuPercent, $MemoryGB, $TimeoutSec, (Get-Location).Path)
