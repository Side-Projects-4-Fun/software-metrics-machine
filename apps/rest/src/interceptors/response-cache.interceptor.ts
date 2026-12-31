import type { CallHandler, ExecutionContext, NestInterceptor } from '@nestjs/common';
import { Injectable, Scope } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, of, tap } from 'rxjs';
import { EnvironmentConfiguration } from '@smmachine/core';
import { Logger } from '@smmachine/utils';
import { ResponseCache } from '../cache/response-cache';

const UNCACHEABLE_PATHS = ['/configuration', '/version'];

function normalizeQueryValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeQueryValue);
  }

  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    return Object.keys(record)
      .sort()
      .map((key) => [key, normalizeQueryValue(record[key])]);
  }

  return value;
}

export function buildResponseCacheKey(request: Request): string {
  const query = request.query as Record<string, unknown>;
  const normalizedQuery = Object.keys(query)
    .sort()
    .map((key) => [key, normalizeQueryValue(query[key])]);

  return JSON.stringify([request.method, request.path, normalizedQuery]);
}

function isUncacheablePath(path: string): boolean {
  return UNCACHEABLE_PATHS.some((excluded) => path.endsWith(excluded));
}

@Injectable({ scope: Scope.REQUEST })
export class ResponseCacheInterceptor implements NestInterceptor {
  private readonly logger: Logger;

  constructor(
    private readonly cache: ResponseCache,
    private readonly config: EnvironmentConfiguration
  ) {
    this.logger = new Logger('ResponseCacheInterceptor', config.loggingLevel);
  }

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<Request>();
    const response = context.switchToHttp().getResponse<Response>();

    if (request.method === 'PUT' && request.path.endsWith('/filters')) {
      return next.handle().pipe(
        tap(() => {
          this.cache.clear();
        })
      );
    }

    if (request.method !== 'GET' || isUncacheablePath(request.path)) {
      return next.handle();
    }

    const ttlSeconds = this.config.getRestCacheTtlSeconds();
    if (ttlSeconds <= 0) {
      return next.handle();
    }

    const key = buildResponseCacheKey(request);
    const cached = this.cache.get(key);
    if (cached !== undefined) {
      response.setHeader('X-SMM-Cache', 'HIT');
      this.logger.info(`Cache hit: ${request.method} ${request.originalUrl}`);
      return of(cached);
    }

    response.setHeader('X-SMM-Cache', 'MISS');

    return next.handle().pipe(
      tap((body: unknown) => {
        if (response.statusCode >= 200 && response.statusCode < 300) {
          this.cache.set(key, body, ttlSeconds);
        }
      })
    );
  }
}
