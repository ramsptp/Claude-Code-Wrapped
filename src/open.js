import { spawn } from 'node:child_process';

/**
 * Open a local file in the default browser. Best effort: returns false if
 * no opener could be started (the CLI then just prints the path).
 * @param {string} file absolute path
 */
export function openInBrowser(file, platform = process.platform) {
  const [cmd, args] =
    platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', file]]
    : platform === 'darwin' ? ['open', [file]]
    : ['xdg-open', [file]];
  try {
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => {});
    child.unref();
    return true;
  } catch {
    return false;
  }
}
