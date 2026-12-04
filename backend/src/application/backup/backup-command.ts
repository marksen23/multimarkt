import { spawn } from 'node:child_process';

export class CommandFailedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommandFailedError';
  }
}

export function runCommand(
  bin: string,
  args: string[],
  env: NodeJS.ProcessEnv,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        reject(new CommandFailedError(`${bin} wurde nicht gefunden.`));
        return;
      }
      reject(error);
    });
    child.on('close', (code) => {
      if (code === 0) {
        resolve({ stdout, stderr });
        return;
      }
      const detail = stderr.trim() || stdout.trim() || `Code ${code}`;
      reject(new CommandFailedError(detail));
    });
  });
}

/** pg_dump und pg_restore müssen Hauptversion 16 sein, sonst lehnt Postgres 16 den Dump ab. */
export async function assertClientMajor(
  bin: string,
  major: number,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  let output = '';
  try {
    const result = await runCommand(bin, ['--version'], env);
    output = `${result.stdout} ${result.stderr}`.trim();
  } catch (error) {
    if (error instanceof CommandFailedError && error.message.includes('nicht gefunden')) {
      throw new CommandFailedError(
        `${bin} wurde nicht gefunden. Das Docker-Image braucht postgresql-client-16.`,
      );
    }
    throw error;
  }
  const found = /(\d+)\./.exec(output);
  if (!found || Number(found[1]) !== major) {
    throw new CommandFailedError(
      `${bin} ist „${output || 'unbekannt'}“. Für Postgres 16 muss es Version 16 sein.`,
    );
  }
}
