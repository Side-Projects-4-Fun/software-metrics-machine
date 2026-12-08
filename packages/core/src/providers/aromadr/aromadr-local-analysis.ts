import { spawn } from 'node:child_process';
import type { Logger } from '@smmachine/utils';

type CommandExecutionResult = {
  code: number;
  stdout: string;
  stderr: string;
};

export type AromaDrLocalAnalysisOptions = {
  containerName: string;
  containerImage: string;
  hostPort: string;
};

export type AromaDrLocalAnalysisResult = {
  hostUrl: string;
};

const AROMADR_READY_TIMEOUT_MS = 5 * 60 * 1000;
const AROMADR_READY_INTERVAL_MS = 5_000;
const AROMADR_READY_LOG_LINE = 'Server is running';

function runCommand(
  command: string,
  args: string[],
  options: { captureOutput?: boolean } = {}
): Promise<CommandExecutionResult> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn(command, args, {
      stdio: options.captureOutput ? 'pipe' : 'inherit',
    });

    let stdout = '';
    let stderr = '';

    if (options.captureOutput) {
      child.stdout?.on('data', (chunk: Buffer) => {
        stdout += chunk.toString();
      });
      child.stderr?.on('data', (chunk: Buffer) => {
        stderr += chunk.toString();
      });
    }

    child.on('error', reject);
    child.on('close', (code) => {
      resolvePromise({ code: code ?? 1, stdout, stderr });
    });
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolvePromise) => setTimeout(resolvePromise, ms));
}

export class AromaDrLocalAnalysis {
  constructor(private readonly logger: Logger) {}

  async run(options: AromaDrLocalAnalysisOptions): Promise<AromaDrLocalAnalysisResult> {
    await this.assertDockerAvailable();

    const containerState = await this.getContainerState(options.containerName);

    if (containerState === 'running') {
      this.logger.info(
        `AromaDr container "${options.containerName}" is already running. Skipping startup.`
      );
    } else if (containerState === 'stopped') {
      this.logger.info(`Starting existing AromaDr container "${options.containerName}"...`);
      const startResult = await runCommand('docker', ['start', options.containerName]);
      if (startResult.code !== 0) {
        throw new Error(`Failed to start AromaDr container "${options.containerName}".`);
      }
    } else {
      const dockerRunArgs = [
        'run',
        '-d',
        '--name',
        options.containerName,
        '-p',
        `${options.hostPort}:3000`,
        options.containerImage,
      ];
      this.logger.info(`Starting AromaDr container "${options.containerName}"...`);

      const runResult = await runCommand('docker', dockerRunArgs);
      if (runResult.code !== 0) {
        throw new Error(`Failed to run AromaDr container "${options.containerName}".`);
      }
    }

    this.logger.info('Waiting for AromaDr to become ready...');
    await this.waitForReady(options.containerName);

    return { hostUrl: `http://localhost:${options.hostPort}` };
  }

  private async assertDockerAvailable(): Promise<void> {
    const result = await runCommand('docker', ['--version'], { captureOutput: true });
    if (result.code !== 0) {
      throw new Error(`Docker is required to run AromaDr. ${result.stderr || result.stdout}`);
    }
  }

  private async getContainerState(
    containerName: string
  ): Promise<'running' | 'stopped' | 'missing'> {
    const result = await runCommand(
      'docker',
      ['inspect', '-f', '{{.State.Running}}', containerName],
      { captureOutput: true }
    );

    if (result.code !== 0) {
      return 'missing';
    }

    return result.stdout.trim().toLowerCase() === 'true' ? 'running' : 'stopped';
  }

  private async waitForReady(containerName: string): Promise<void> {
    const startedAt = Date.now();

    while (Date.now() - startedAt < AROMADR_READY_TIMEOUT_MS) {
      const result = await runCommand('docker', ['logs', '--tail', '5000', containerName], {
        captureOutput: true,
      });

      if (result.code !== 0) {
        throw new Error(
          `Failed to read AromaDr logs while waiting for readiness on container "${containerName}". ${result.stderr || result.stdout}`
        );
      }

      if (
        result.stdout.includes(AROMADR_READY_LOG_LINE) ||
        result.stderr.includes(AROMADR_READY_LOG_LINE)
      ) {
        return;
      }

      await sleep(AROMADR_READY_INTERVAL_MS);
    }

    throw new Error(
      `AromaDr did not become ready within the expected timeout for container "${containerName}".`
    );
  }
}
