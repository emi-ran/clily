import { execFileSync } from "node:child_process";
import { sanitizeHistoryLine } from "./history.js";
import type { ClilyConfig } from "../types.js";

const maxScreenLines = 100;
const maxScreenChars = 6000;

// The child shares our console, so it can read what the user currently sees.
// Output is base64 because changing the child's encoding would change the console code page.
const readScreenScript = `
$ProgressPreference = 'SilentlyContinue'
$ui = $Host.UI.RawUI
$bottom = $ui.CursorPosition.Y
$top = [Math]::Max(0, $bottom - ${maxScreenLines})
$width = $ui.BufferSize.Width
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
[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($text.ToString()))
`;

function readConsoleScreen(): string {
  if (process.platform !== "win32") {
    return "";
  }

  // Do not set windowsHide: it would give the child its own empty console.
  const encoded = execFileSync(
    "powershell.exe",
    ["-NoProfile", "-NonInteractive", "-EncodedCommand", Buffer.from(readScreenScript, "utf16le").toString("base64")],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000 }
  );

  return Buffer.from(encoded.trim(), "base64").toString("utf8");
}

export function prepareScreenText(raw: string, maskSecrets: boolean): string {
  const lines = raw.split(/\r?\n/u).map((line) => line.trimEnd()).filter(Boolean).slice(-maxScreenLines);
  const text = (maskSecrets ? lines.map(sanitizeHistoryLine) : lines).join("\n");
  return text.slice(-maxScreenChars);
}

export function loadScreenContext(config: ClilyConfig, read: () => string = readConsoleScreen): string {
  if (!config.privacy.readScreen) {
    return "";
  }

  try {
    return prepareScreenText(read(), config.privacy.maskSecrets);
  } catch {
    // No readable console (for example Git Bash or a redirected session).
    return "";
  }
}
