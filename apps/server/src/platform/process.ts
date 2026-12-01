/**
 * Runs an external program, such as pdftoppm, waits for it and returns what it
 * wrote to stdout. It fails when the program is missing, exits with an error
 * or runs longer than the timeout, with the end of what the program wrote to
 * stderr.
 */
export async function runCommand(
  command: readonly string[],
  options: { timeoutMs: number; env?: Record<string, string> },
): Promise<string> {
  let child: ReturnType<typeof Bun.spawn<"ignore", "pipe", "pipe">>;
  try {
    child = Bun.spawn([...command], {
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
      env: options.env ? { ...process.env, ...options.env } : undefined,
    });
  } catch (cause) {
    throw new CommandError(`${command[0]} could not be started`, { cause });
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGKILL");
  }, options.timeoutMs);

  // Both pipes are read while the program runs, so a full pipe never blocks it.
  const [exitCode, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]).finally(() => clearTimeout(timer));
  if (timedOut) throw new CommandError(`${command[0]} took longer than ${options.timeoutMs} ms`);
  if (exitCode !== 0) {
    throw new CommandError(`${command[0]} exited with ${exitCode}: ${stderr.trim().slice(-500)}`);
  }
  return stdout;
}

export class CommandError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CommandError";
  }
}
