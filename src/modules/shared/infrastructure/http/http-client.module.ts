/**
 * @file HTTP client module binding a resilient HTTP client to HTTP_CLIENT_PORT.
 */

import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HttpModule, HttpService } from '@nestjs/axios';
import { HTTP_CLIENT_PORT, RESILIENCE_EXECUTOR } from '../../ports/tokens.js';
import {
  httpConfig,
  HTTP_CONFIG,
} from '../../../../common/config/http.config.js';
import type { HttpConfig as HttpConfigType } from '../../../../common/config/http.config.js';
import { AxiosHttpClientAdapter } from './axios-http-client.adapter.js';
import { ResilienceModule } from '../resilience/resilience.module.js';
import type { ResilienceExecutor } from '../../ports/resilience-executor.port.js';
import type {
  HttpClientPort,
  HttpRequestOptions,
} from '../../ports/http-client.port.js';

class ResilientHttpClient implements HttpClientPort {
  public constructor(
    private readonly inner: HttpClientPort,
    private readonly resilience: ResilienceExecutor,
  ) {}

  public async request<T>(options: HttpRequestOptions): Promise<T> {
    const key = `http:${options.method}:${options.url}`;
    return this.resilience.execute(() => this.inner.request<T>(options), key);
  }

  public async get<T>(
    url: string,
    options?: Omit<HttpRequestOptions, 'method' | 'url'>,
  ): Promise<T> {
    return this.request<T>({ ...options, method: 'GET', url });
  }

  public async post<T>(
    url: string,
    body?: unknown,
    options?: Omit<HttpRequestOptions, 'method' | 'url' | 'body'>,
  ): Promise<T> {
    return this.request<T>({ ...options, method: 'POST', url, body });
  }
}

@Module({
  imports: [
    ConfigModule.forFeature(httpConfig),
    HttpModule.registerAsync({
      imports: [ConfigModule],
      useFactory: (cfg: HttpConfigType) => ({
        timeout: cfg.timeoutMs,
        maxRedirects: cfg.maxRedirects,
        headers: cfg.baseHeaders,
      }),
      inject: [HTTP_CONFIG],
    }),
    ResilienceModule,
  ],
  providers: [
    {
      provide: HTTP_CLIENT_PORT,
      useFactory: (
        httpService: HttpService,
        cfg: HttpConfigType,
        resilience: ResilienceExecutor,
      ) => {
        const inner = new AxiosHttpClientAdapter(httpService.axiosRef, cfg);
        return new ResilientHttpClient(inner, resilience);
      },
      inject: [HttpService, HTTP_CONFIG, RESILIENCE_EXECUTOR],
    },
  ],
  exports: [HTTP_CLIENT_PORT],
})
export class HttpClientModule {}
