import { vi } from 'vitest';
import { Logger, type LogLevel } from '@smmachine/utils';

export type MockLogger = Logger & {
  debug: ReturnType<typeof vi.fn>;
  info: ReturnType<typeof vi.fn>;
  warn: ReturnType<typeof vi.fn>;
  error: ReturnType<typeof vi.fn>;
  critical: ReturnType<typeof vi.fn>;
};

export class MockLoggerBuilder {
  private level: LogLevel = 'CRITICAL';

  withLevel(level: LogLevel): this {
    this.level = level;
    return this;
  }

  build(): MockLogger {
    const logger = new Logger('MockLogger', {
      level: this.level,
    }) as MockLogger;

    logger.debug = vi.fn<(message: string, data?: unknown) => void>();
    logger.info = vi.fn<(message: string, data?: unknown) => void>();
    logger.warn = vi.fn<(message: string, data?: unknown) => void>();
    logger.error = vi.fn<(message: string, data?: unknown) => void>();
    logger.critical = vi.fn<(message: string, data?: unknown) => void>();

    return logger;
  }
}
