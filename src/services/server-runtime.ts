import { FetchHttpClient } from '@effect/platform';
import { BunContext } from '@effect/platform-bun';
import { Effect, Layer, Logger, LogLevel, ManagedRuntime } from 'effect';
import { globalValue } from 'effect/GlobalValue';

// https://github.com/mcrovero/effect-nextjs/tree/main?tab=readme-ov-file#stateful-layers
export const StatefulServerLayer = Layer.mergeAll(
  FetchHttpClient.layer,
  BunContext.layer,
  Logger.minimumLogLevel(LogLevel.Debug),
);

export const serverRuntime = globalValue('Listening/ServerRuntime', () => {
  const runtime = ManagedRuntime.make(StatefulServerLayer);
  process.on('SIGINT', () => {
    void runtime.dispose();
  });
  process.on('SIGTERM', () => {
    void runtime.dispose();
  });
  return runtime;
});

// Ctr+F "Ephemeral" in https://github.com/mcrovero/effect-nextjs/tree/main?tab=readme-ov-file#stateful-layers
export const ServerEnvLayer = Layer.effectContext(
  serverRuntime.runtimeEffect.pipe(Effect.map((runtime) => runtime.context)),
);
