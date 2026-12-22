import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import { sanitizeHistoryLine } from "./history.js";
import type { ClilyConfig } from "../types.js";

const execFileAsync = promisify(execFile);

const maxScreenLines = 100;
const maxScreenChars = 6000;

// The child shares our console, so it can read what the user currently sees.
// Try RawUI first (fast), then fall back to direct Win32 CONOUT$ reads when
// RawUI fails or returns an empty buffer (common with redirected/ConPTY hosts).
// Output is base64 because changing the child's encoding would change the console code page.
const readScreenScript = `
$ProgressPreference = 'SilentlyContinue'
$maxLines = ${maxScreenLines}

function Read-WithRawUI {
  $ui = $Host.UI.RawUI
  $width = $ui.BufferSize.Width
  $height = $ui.BufferSize.Height
  if ($width -le 0 -or $height -le 0) { return '' }
  $bottom = [Math]::Min($height - 1, [Math]::Max(0, $ui.CursorPosition.Y))
  $top = [Math]::Max(0, $bottom - $maxLines + 1)
  $area = New-Object System.Management.Automation.Host.Rectangle 0, $top, ($width - 1), $bottom
  $cells = $ui.GetBufferContents($area)
  $text = New-Object System.Text.StringBuilder
  for ($row = 0; $row -le $cells.GetUpperBound(0); $row++) {
    $line = New-Object System.Text.StringBuilder
    for ($column = 0; $column -le $cells.GetUpperBound(1); $column++) {
      $cell = $cells[$row, $column]
      if ($cell.BufferCellType -ne 'Trailing') { [void]$line.Append($cell.Character) }
    }
    [void]$text.AppendLine($line.ToString().TrimEnd())
  }
  return $text.ToString()
}

function Read-WithConOut {
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class ClilyConOut {
  [StructLayout(LayoutKind.Sequential)] public struct COORD { public short X; public short Y; }
  [StructLayout(LayoutKind.Sequential)] public struct SMALL_RECT { public short Left, Top, Right, Bottom; }
  [StructLayout(LayoutKind.Sequential)] public struct CSBI {
    public COORD Size;
    public COORD Cursor;
    public short Attrs;
    public SMALL_RECT Window;
    public COORD MaxSize;
  }
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern IntPtr CreateFileW(string name, uint access, uint share, IntPtr sec, uint disp, uint flags, IntPtr tmpl);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool GetConsoleScreenBufferInfo(IntPtr handle, out CSBI info);
  [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
  static extern bool ReadConsoleOutputCharacterW(IntPtr handle, char[] buf, uint len, COORD coord, out uint read);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool CloseHandle(IntPtr handle);

  public static string Read(int maxLines) {
    IntPtr h = CreateFileW("CONOUT$", 0x80000000u, 3u, IntPtr.Zero, 3u, 0u, IntPtr.Zero);
    if (h == new IntPtr(-1)) return "";
    try {
      CSBI info;
      if (!GetConsoleScreenBufferInfo(h, out info)) return "";
      int width = info.Size.X;
      int height = info.Size.Y;
      if (width <= 0 || height <= 0) return "";
      int bottom = Math.Min(height - 1, Math.Max(0, (int)info.Cursor.Y));
      int top = Math.Max(0, bottom - maxLines + 1);
      var sb = new StringBuilder();
      var rowBuf = new char[width];
      for (int y = top; y <= bottom; y++) {
        uint read;
        COORD coord = new COORD { X = 0, Y = (short)y };
        if (ReadConsoleOutputCharacterW(h, rowBuf, (uint)width, coord, out read)) {
          sb.AppendLine(new string(rowBuf, 0, (int)read).TrimEnd());
        }
      }
      return sb.ToString();
    } finally {
      CloseHandle(h);
    }
  }
}
'@
  return [ClilyConOut]::Read($maxLines)
}

$raw = ''
try { $raw = Read-WithRawUI } catch { $raw = '' }
if ([string]::IsNullOrWhiteSpace($raw)) {
  try { $raw = Read-WithConOut } catch { $raw = '' }
}
[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($raw))
`;

function debugScreen(message: string): void {
  if (process.env.CLILY_DEBUG_SCREEN === "1") {
    process.stderr.write(`[clily:screen] ${message}\n`);
  }
}

function readConsoleScreen(): string {
  if (process.platform !== "win32") {
    return "";
  }

  // Do not set windowsHide: it would give the child its own empty console.
  const encoded = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(readScreenScript, "utf16le").toString("base64")],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 8000 }
  );

  return Buffer.from(encoded.trim(), "base64").toString("utf8");
}

async function readConsoleScreenAsync(): Promise<string> {
  if (process.platform !== "win32") {
    return "";
  }

  // Do not set windowsHide: it would give the child its own empty console.
  const { stdout } = await execFileAsync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(readScreenScript, "utf16le").toString("base64")],
    { encoding: "utf8", windowsHide: false, timeout: 8000 }
  );

  return Buffer.from(stdout.trim(), "base64").toString("utf8");
}

const trailingClilyPromptPattern = /^(?:PS\s+.*>|.*>|.*\$|.*#)\s*(?:(?:\$env:[A-Za-z_][A-Za-z0-9_]*=[^;]+;\s*)|(?:set\s+[A-Za-z_][A-Za-z0-9_]*=[^&]+&&\s*))*clily(?:\s|$)/iu;

function stripTrailingClilyInvocation(lines: string[]): string[] {
  const result = [...lines];
  // Only inspect the tail so earlier clily exchanges stay visible as context.
  for (let i = result.length - 1; i >= Math.max(0, result.length - 4); i--) {
    if (trailingClilyPromptPattern.test(result[i] ?? "")) {
      return result.slice(0, i);
    }
  }
  return result;
}

export function prepareScreenText(raw: string, maskSecrets: boolean): string {
  const nonEmpty = raw.split(/\r?\n/u).map((line) => line.trimEnd()).filter(Boolean).slice(-maxScreenLines);
  const lines = stripTrailingClilyInvocation(nonEmpty);
  const text = (maskSecrets ? lines.map(sanitizeHistoryLine) : lines).join("\n");
  return text.slice(-maxScreenChars);
}

export function loadScreenContext(config: ClilyConfig, read: () => string = readConsoleScreen): string {
  if (!config.privacy.readScreen) {
    return "";
  }

  try {
    const text = prepareScreenText(read(), config.privacy.maskSecrets);
    debugScreen(`captured ${text.length} chars`);
    return text;
  } catch (error) {
    debugScreen(`failed: ${error instanceof Error ? error.message : String(error)}`);
    // No readable console (for example Git Bash or a redirected session).
    return "";
  }
}

export async function loadScreenContextAsync(
  config: ClilyConfig,
  read: () => Promise<string> = readConsoleScreenAsync
): Promise<string> {
  if (!config.privacy.readScreen) {
    return "";
  }

  try {
    const text = prepareScreenText(await read(), config.privacy.maskSecrets);
    debugScreen(`captured ${text.length} chars`);
    return text;
  } catch (error) {
    debugScreen(`failed: ${error instanceof Error ? error.message : String(error)}`);
    // No readable console (for example Git Bash or a redirected session).
    return "";
  }
}
