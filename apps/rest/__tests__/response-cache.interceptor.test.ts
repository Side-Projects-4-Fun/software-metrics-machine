import type {
  CallHandler,
  ExecutionContext,
  HttpArgumentsHost,
  RpcArgumentsHost,
  Type,
  WsArgumentsHost,
} from '@nestjs/common';
import { defer, firstValueFrom, of, type Observable } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { EnvironmentConfiguration } from '@smmachine/core';
import { ResponseCache } from '../src/cache/response-cache';
import { ResponseCacheInterceptor } from '../src/interceptors/response-cache.interceptor';

interface FakeRequest {
  method: string;
  path: string;
  originalUrl: string;
  query: Record<string, unknown>;
}

interface FakeResponse {
  statusCode: number;
  headers: Record<string, string>;
  setHeader(name: string, value: string): void;
}

function createResponse(): FakeResponse {
  const headers: Record<string, string> = {};
  return {
    statusCode: 200,
    headers,
    setHeader(name: string, value: string): void {
      headers[name] = value;
    },
  };
}

class FakeExecutionContext implements ExecutionContext {
  private readonly requestValue: unknown;
  private readonly responseValue: unknown;

  constructor(request: FakeRequest, response: FakeResponse) {
    this.requestValue = request;
    this.responseValue = response;
  }

  getClass<ClassType = unknown>(): Type<ClassType> {
    throw new Error('not used');
  }

  getHandler(): (...args: unknown[]) => unknown {
    throw new Error('not used');
  }

  getArgs<Args extends Array<unknown> = Array<unknown>>(): Args {
    throw new Error('not used');
  }

  getArgByIndex<Item = unknown>(_index: number): Item {
    throw new Error('not used');
  }

  switchToRpc(): RpcArgumentsHost {
    throw new Error('not used');
  }

  switchToWs(): WsArgumentsHost {
    throw new Error('not used');
  }

  getType<ContextType extends string = string>(): ContextType {
    return 'http' as ContextType;
  }

  switchToHttp(): HttpArgumentsHost {
    return {
      getRequest: <Item = unknown>(): Item => this.requestValue as Item,
      getResponse: <Item = unknown>(): Item => this.responseValue as Item,
      getNext: <Item = unknown>(): Item => {
        throw new Error('not used');
      },
    };
  }
}

function createRequest(overrides: Partial<FakeRequest> = {}): FakeRequest {
  const path = overrides.path ?? '/items';
  return {
    method: 'GET',
    path,
    originalUrl: overrides.originalUrl ?? path,
    query: {},
    ...overrides,
  };
}

async function intercept(
  interceptor: ResponseCacheInterceptor,
  request: FakeRequest,
  response: FakeResponse,
  handler: () => unknown
): Promise<unknown> {
  const next: CallHandler = {
    handle: (): Observable<unknown> => defer(() => of(handler())),
  };
  const result = interceptor.intercept(new FakeExecutionContext(request, response), next);

  return firstValueFrom(await Promise.resolve(result));
}

describe('ResponseCacheInterceptor', () => {
  function createInterceptor(
    ttlSeconds: number,
    loggingLevel: EnvironmentConfiguration['loggingLevel'] = 'CRITICAL'
  ): {
    interceptor: ResponseCacheInterceptor;
    cache: ResponseCache;
  } {
    const cache = new ResponseCache();
    const config = new EnvironmentConfiguration({
      restCacheTtlSeconds: ttlSeconds,
      loggingLevel,
    });
    return { interceptor: new ResponseCacheInterceptor(cache, config), cache };
  }

  it('serves repeated identical requests from the cache', async () => {
    const { interceptor } = createInterceptor(60);
    let calls = 0;
    const handler = (): { result: { calls: number } } => {
      calls += 1;
      return { result: { calls } };
    };
    const request = createRequest({ query: { start_date: '2026-01-01', status: 'merged' } });

    const firstResponse = createResponse();
    const firstBody = await intercept(interceptor, request, firstResponse, handler);

    const secondResponse = createResponse();
    const secondBody = await intercept(interceptor, request, secondResponse, handler);

    expect(firstResponse.headers['X-SMM-Cache']).toBe('MISS');
    expect(secondResponse.headers['X-SMM-Cache']).toBe('HIT');
    expect(secondBody).toEqual(firstBody);
    expect(calls).toBe(1);
  });

  it('logs an info message and returns the cached response on a cache hit', async () => {
    const { interceptor } = createInterceptor(60, 'INFO');
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const handler = (): { result: boolean } => ({ result: true });
    const request = createRequest({ originalUrl: '/items?status=merged' });

    await intercept(interceptor, request, createResponse(), handler);
    const secondBody = await intercept(interceptor, request, createResponse(), handler);

    expect(secondBody).toEqual({ result: true });
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining(
        '[INFO] [ResponseCacheInterceptor] Cache hit: GET /items?status=merged'
      )
    );
    logSpy.mockRestore();
  });

  it('keys the cache on every query filter', async () => {
    const { interceptor } = createInterceptor(60);
    let calls = 0;
    const handler = (): { result: { calls: number } } => {
      calls += 1;
      return { result: { calls } };
    };

    await intercept(
      interceptor,
      createRequest({ query: { status: 'merged' } }),
      createResponse(),
      handler
    );
    await intercept(
      interceptor,
      createRequest({ query: { status: 'open' } }),
      createResponse(),
      handler
    );

    expect(calls).toBe(2);
  });

  it('treats a different filter ordering as the same cache entry', async () => {
    const { interceptor } = createInterceptor(60);
    let calls = 0;
    const handler = (): { result: { calls: number } } => {
      calls += 1;
      return { result: { calls } };
    };

    await intercept(
      interceptor,
      createRequest({ query: { start_date: '2026-01-01', status: 'merged' } }),
      createResponse(),
      handler
    );
    const response = createResponse();
    await intercept(
      interceptor,
      createRequest({ query: { status: 'merged', start_date: '2026-01-01' } }),
      response,
      handler
    );

    expect(response.headers['X-SMM-Cache']).toBe('HIT');
    expect(calls).toBe(1);
  });

  it('keeps repeated query parameters distinct from a single value', async () => {
    const { interceptor } = createInterceptor(60);
    let calls = 0;
    const handler = (): { result: { calls: number } } => {
      calls += 1;
      return { result: { calls } };
    };

    await intercept(
      interceptor,
      createRequest({ query: { selectedAuthors: 'Alice' } }),
      createResponse(),
      handler
    );
    await intercept(
      interceptor,
      createRequest({ query: { selectedAuthors: ['Alice', 'Bob'] } }),
      createResponse(),
      handler
    );

    expect(calls).toBe(2);
  });

  it('does not cache when the configured TTL is disabled', async () => {
    const { interceptor, cache } = createInterceptor(0);
    let calls = 0;
    const handler = (): { result: { calls: number } } => {
      calls += 1;
      return { result: { calls } };
    };
    const response = createResponse();

    await intercept(interceptor, createRequest(), response, handler);
    await intercept(interceptor, createRequest(), createResponse(), handler);

    expect(response.headers['X-SMM-Cache']).toBeUndefined();
    expect(cache.size).toBe(0);
    expect(calls).toBe(2);
  });

  it('never caches the configuration endpoint', async () => {
    const { interceptor } = createInterceptor(60);
    let calls = 0;
    const handler = (): { result: { calls: number } } => {
      calls += 1;
      return { result: { calls } };
    };

    await intercept(
      interceptor,
      createRequest({ path: '/configuration' }),
      createResponse(),
      handler
    );
    await intercept(
      interceptor,
      createRequest({ path: '/configuration' }),
      createResponse(),
      handler
    );

    expect(calls).toBe(2);
  });

  it('never caches the version endpoint', async () => {
    const { interceptor } = createInterceptor(60);
    let calls = 0;
    const handler = (): { result: { calls: number } } => {
      calls += 1;
      return { result: { calls } };
    };

    await intercept(interceptor, createRequest({ path: '/version' }), createResponse(), handler);
    await intercept(interceptor, createRequest({ path: '/version' }), createResponse(), handler);

    expect(calls).toBe(2);
  });

  it('clears cached responses when saved filters are updated', async () => {
    const { interceptor, cache } = createInterceptor(60);
    let calls = 0;
    const handler = (): { result: { calls: number } } => {
      calls += 1;
      return { result: { calls } };
    };

    await intercept(interceptor, createRequest(), createResponse(), handler);
    await intercept(
      interceptor,
      createRequest({ method: 'PUT', path: '/filters' }),
      createResponse(),
      () => ({ result: { ok: true } })
    );
    const response = createResponse();
    await intercept(interceptor, createRequest(), response, handler);

    expect(cache.size).toBe(1);
    expect(response.headers['X-SMM-Cache']).toBe('MISS');
    expect(calls).toBe(2);
  });

  it('does not cache non-GET requests', async () => {
    const { interceptor, cache } = createInterceptor(60);
    const body = await intercept(
      interceptor,
      createRequest({ method: 'POST' }),
      createResponse(),
      () => ({ result: { ok: true } })
    );

    expect(body).toEqual({ result: { ok: true } });
    expect(cache.size).toBe(0);
  });
});
