import { HttpApiBuilder, HttpMiddleware, HttpServer } from '@effect/platform';
import { createFileRoute } from '@tanstack/react-router';
import { Layer } from 'effect';
import { ApiImplLive } from '@/services/api-live';
import { ServerEnvLayer, serverRuntime } from '@/services/server-runtime';

const ApiLayer = ApiImplLive.pipe(
  Layer.provide(ServerEnvLayer),
  Layer.merge(HttpServer.layerContext),
);

const { dispose, handler } = HttpApiBuilder.toWebHandler(ApiLayer, {
  middleware: HttpMiddleware.logger,
  memoMap: serverRuntime.memoMap,
});

process.on('SIGINT', () => {
  void dispose();
});
process.on('SIGTERM', () => {
  void dispose();
});

const allHandler = async ({ request }: { request: Request }) => {
  // Create our own AbortController - DO NOT use request.signal
  // because srvx fires abort when body read completes (not client disconnect)
  const ac = new AbortController();

  // Forward real client disconnects to our controller
  // (This is what TanStack Start's server-functions-handler does)
  const forwardAbort = () => {
    ac.abort();
  };
  request.signal.addEventListener('abort', forwardAbort);

  // Build a proper Web Request from primitives
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';

  const safeReq = new Request(request.url, {
    method: request.method,
    headers: request.headers,
    body: hasBody ? request.body : undefined,
    signal: ac.signal,
    // Node/Undici requires duplex for streaming bodies
    ...(hasBody && { duplex: 'half' }),
  } as RequestInit);

  try {
    const response = await handler(safeReq);
    return response;
  } finally {
    // Clean up the listener
    request.signal.removeEventListener('abort', forwardAbort);
  }
};

export const Route = createFileRoute('/api/$')({
  server: {
    handlers: {
      GET: allHandler,
      POST: allHandler,
      PUT: allHandler,
      DELETE: allHandler,
      PATCH: allHandler,
      OPTIONS: allHandler,
    },
  },
});
