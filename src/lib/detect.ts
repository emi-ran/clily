import { execFileSync } from "node:child_process";
import type { ShellName } from "../types.js";

export function detectWindowsShellFromAncestors(ancestors: string): ShellName {
  for (const name of ancestors.split(/\r?\n/)) {
    if (/^(?:powershell|pwsh)\.exe$/i.test(name.trim())) return "powershell";
    if (/^cmd\.exe$/i.test(name.trim())) return "cmd";
    if (/^(?:bash|zsh)\.exe$/i.test(name.trim())) return name.trim().toLowerCase().startsWith("zsh") ? "zsh" : "bash";
  }
  return "unknown";
}

export function detectShell(): ShellName {
  const shell = process.env.SHELL?.toLowerCase() ?? "";
  if (process.platform === "win32") {
    try {
      const script = `$id=${process.ppid}; for ($i=0; $i -lt 12 -and $id; $i++) { $p=Get-CimInstance Win32_Process -Filter "ProcessId=$id"; if (!$p) { break }; $p.Name; $id=$p.ParentProcessId }`;
      const ancestors = execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { encoding: "utf8", timeout: 5000, windowsHide: true });
      return detectWindowsShellFromAncestors(ancestors);
    } catch {
      return "unknown";
    }
  }

  if (shell.includes("zsh")) {
    return "zsh";
  }

  if (shell.includes("bash")) {
    return "bash";
  }

  return "unknown";
}

export function detectOsLabel(): string {
  if (process.platform === "win32") {
    return "windows";
  }

  if (process.platform === "darwin") {
    return "macos";
  }

  if (process.platform === "linux") {
    return "linux";
  }

  return process.platform;
}
