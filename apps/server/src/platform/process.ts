/**
 * Runs an external program, such as pdftoppm, and waits for it. It fails when
 * the program is missing, exits with an error or runs longer than the timeout,
 * with the end of what the program wrote to stderr.
 */
export async function runCommand(command: readonly string[], options: { timeoutMs: number }): Promise<void> {
  let child: ReturnType<typeof Bun.spawn<"ignore", "ignore", "pipe">>;
  try {
    child = Bun.spawn([...command], { stdin: "ignore", stdout: "ignore", stderr: "pipe" });
  } catch (cause) {
    throw new CommandError(`${command[0]} could not be started`, { cause });
  }

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    child.kill("SIGKILL");
  }, options.timeoutMs);

  const [exitCode, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()]).finally(
    () => clearTimeout(timer),
  );
  if (timedOut) throw new CommandError(`${command[0]} took longer than ${options.timeoutMs} ms`);
  if (exitCode !== 0) {
    throw new CommandError(`${command[0]} exited with ${exitCode}: ${stderr.trim().slice(-500)}`);
  }
}

export class CommandError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = "CommandError";
  }
}
