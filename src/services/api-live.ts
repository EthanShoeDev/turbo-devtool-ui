import {
  Command,
  FileSystem,
  HttpApiBuilder,
  HttpApiError,
  HttpApiScalar,
  HttpApiSwagger,
  HttpServerResponse,
  Path,
} from '@effect/platform';
import type { BadArgument, SystemError } from '@effect/platform/Error';
import { Effect, Layer, Schema } from 'effect';
import type { ParseError } from 'effect/ParseResult';
import JSON5 from 'json5';
import {
  ApiHttpApiContract,
  InternalServerError,
  type ListPackagesResponseSchema,
  PackageDetailsResponseSchema,
  PackageJsonSchema,
  TurboConfSchema,
  TurboLsOutputJsonSchema,
  type UpdatePackageDetailsPayloadSchema,
} from '@/services/api-contract';

export const BASE_PREFIX = '/api';
const WORKING_DIRECTORY = '/home/ethan/listening-astro';

const sharedEndpointErrorMapping = <A, E, R>(
  handlerEffect: Effect.Effect<
    A,
    E | BadArgument | SystemError | ParseError,
    R
  >,
) =>
  handlerEffect.pipe(
    Effect.tapErrorCause((cause) =>
      Effect.logError('Unhandled error in api handler', cause),
    ),
    Effect.catchTag(
      'BadArgument',
      () => new InternalServerError({ message: 'Bad arg' }),
    ),
    Effect.catchTag(
      'SystemError',
      () => new InternalServerError({ message: 'System error' }),
    ),
    Effect.catchTag(
      'ParseError',
      () => new InternalServerError({ message: 'Parse error' }),
    ),
  );

const getPackageConfigType = (
  files: Array<string>,
): 'json' | 'none' | 'jsonc' => {
  const configFile = files.find(
    (file) => file === 'turbo.jsonc' || file === 'turbo.json',
  );
  return configFile
    ? configFile.endsWith('.jsonc')
      ? 'jsonc'
      : 'json'
    : 'none';
};

const lsPackages = Effect.gen(function* () {
  yield* Effect.log('Listing packages');
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const turboLsOutput = yield* turboLsCommand();

  // Get workspace root package info
  const rootFiles = yield* fs.readDirectory(WORKING_DIRECTORY);
  const rootPackageJsonRaw = yield* fs.readFileString(
    path.join(WORKING_DIRECTORY, 'package.json'),
  );
  const rootPackageJson = yield* Effect.try({
    try: () => JSON.parse(rootPackageJsonRaw) as { name?: string },
    catch: () =>
      new InternalServerError({
        message: 'Failed to parse root package.json',
      }),
  });
  const rootPackageName = rootPackageJson.name ?? '(workspace root)';

  // Build items list with workspace root first
  const packageItems = yield* Effect.all(
    turboLsOutput.packages.items.map((item) =>
      Effect.gen(function* () {
        const dirPath = path.join(WORKING_DIRECTORY, item.path);
        yield* Effect.log(`Reading directory: ${dirPath}`);
        const files = yield* fs.readDirectory(dirPath);

        return {
          name: item.name,
          path: item.path,
          configType: getPackageConfigType(files),
          isWorkspaceRoot: false,
        };
      }),
    ),
  );

  // Add workspace root at the beginning
  const rootItem = {
    name: rootPackageName,
    path: '.',
    configType: getPackageConfigType(rootFiles),
    isWorkspaceRoot: true,
  };

  const resp: typeof ListPackagesResponseSchema.Type = {
    packageManager: turboLsOutput.packageManager,
    path: WORKING_DIRECTORY,
    packages: {
      count: turboLsOutput.packages.count + 1,
      items: [rootItem, ...packageItems],
    },
  };

  return resp;
});

const turboLsCommand = () =>
  Effect.gen(function* () {
    const rawTurboLsOutput = yield* Command.make(
      'turbo',
      'ls',
      '--output',
      'json',
    ).pipe(
      Command.workingDirectory(WORKING_DIRECTORY),
      Command.runInShell(true),
      Command.string,
    );
    const turboLsOutputJson = yield* Effect.try({
      try: () => JSON.parse(rawTurboLsOutput),
      catch: () =>
        new InternalServerError({
          message: 'Failed to parse turbo ls output as JSON',
        }),
    });

    const turboLsOutput = yield* Schema.decodeUnknown(TurboLsOutputJsonSchema)(
      turboLsOutputJson,
    );
    return turboLsOutput;
  });

const resolvePathFromPackageName = (packageName: string) =>
  Effect.gen(function* () {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    // Check if this is the workspace root
    const rootPackageJsonRaw = yield* fs.readFileString(
      path.join(WORKING_DIRECTORY, 'package.json'),
    );
    const rootPackageJson = yield* Effect.try({
      try: () => JSON.parse(rootPackageJsonRaw) as { name?: string },
      catch: () =>
        new InternalServerError({
          message: 'Failed to parse root package.json',
        }),
    });
    const rootPackageName = rootPackageJson.name ?? '(workspace root)';

    // If it matches root, return '.'
    if (packageName === rootPackageName) {
      return '.';
    }

    // Otherwise look in turbo ls output
    const turboLsOutput = yield* turboLsCommand();
    const pkg = turboLsOutput.packages.items.find(
      (item) => item.name === packageName,
    );
    if (!pkg) {
      yield* Effect.logError(`Package not found: ${packageName}`);
      throw new HttpApiError.NotFound();
    }
    return pkg.path;
  });

const getPackageDetails = (packageName: string) =>
  Effect.gen(function* () {
    const pkgPath = yield* resolvePathFromPackageName(packageName);
    yield* Effect.log(`Getting package details for ${pkgPath}`);
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    const turboConfPathFn = (confType: 'json' | 'jsonc') =>
      path.join(WORKING_DIRECTORY, pkgPath, `turbo.${confType}`);

    const turboConfPath = yield* Effect.gen(function* () {
      if (yield* fs.exists(turboConfPathFn('jsonc')))
        return turboConfPathFn('jsonc');
      if (yield* fs.exists(turboConfPathFn('json')))
        return turboConfPathFn('json');
      return null;
    });
    const turboConfig = yield* Effect.gen(function* () {
      if (!turboConfPath) return null;

      const turboConfigRaw = yield* fs.readFileString(turboConfPath);
      const turboConfigUnknown = yield* Effect.try({
        try: () => JSON5.parse(turboConfigRaw),
        catch: () =>
          new InternalServerError({
            message: 'Failed to parse turbo.json as JSON',
          }),
      });

      return yield* Schema.decodeUnknown(TurboConfSchema)(turboConfigUnknown);
    });

    const packageJsonPath = path.join(
      WORKING_DIRECTORY,
      pkgPath,
      'package.json',
    );
    const packageJsonRaw = yield* fs.readFileString(packageJsonPath);
    const packageJsonUnknown = yield* Effect.try({
      try: () => JSON.parse(packageJsonRaw),
      catch: () =>
        new InternalServerError({
          message: 'Failed to parse package.json as JSON',
        }),
    });

    const packageJson =
      yield* Schema.decodeUnknown(PackageJsonSchema)(packageJsonUnknown);
    return PackageDetailsResponseSchema.make({
      packageJson,
      turboConfig,
    });
  });

const ensureTurboConfigUsesJsonc = (packageName: string) =>
  Effect.gen(function* () {
    const pkgPath = yield* resolvePathFromPackageName(packageName);
    yield* Effect.log(`Ensuring turbo config uses jsonc for ${pkgPath}`);
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const turboJsoncConfigPath = path.join(
      WORKING_DIRECTORY,
      pkgPath,
      'turbo.jsonc',
    );
    if (yield* fs.exists(turboJsoncConfigPath)) {
      yield* Effect.log('Turbo config already uses jsonc');
      return;
    }
    const turboJsonConfigPath = path.join(
      WORKING_DIRECTORY,
      pkgPath,
      'turbo.json',
    );
    if (yield* fs.exists(turboJsonConfigPath)) {
      yield* Effect.log('Turbo config found, renaming to .jsonc');
      yield* fs.rename(turboJsonConfigPath, turboJsoncConfigPath);
      return;
    }
    yield* Effect.log('No turbo config found, creating new one');
    const turboConfig = {
      tasks: {},
    };
    yield* fs.writeFileString(
      turboJsoncConfigPath,
      JSON.stringify(turboConfig, null, 2),
    );
    return;
  });

const updatePackageDetails = (
  packageName: string,
  payload: typeof UpdatePackageDetailsPayloadSchema.Type,
) =>
  Effect.gen(function* () {
    const pkgPath = yield* resolvePathFromPackageName(packageName);
    yield* Effect.log(`Updating package details for ${pkgPath}`);
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    // Update package.json scripts if provided
    if (payload.packageJsonScripts) {
      const packageJsonPath = path.join(
        WORKING_DIRECTORY,
        pkgPath,
        'package.json',
      );
      const packageJsonRaw = yield* fs.readFileString(packageJsonPath);
      const packageJsonUnknown = yield* Effect.try({
        try: () => JSON.parse(packageJsonRaw) as Record<string, unknown>,
        catch: () =>
          new InternalServerError({
            message: 'Failed to parse package.json as JSON',
          }),
      });

      // Update scripts in the parsed JSON (preserving other fields)
      const existingScripts =
        (packageJsonUnknown.scripts as Record<string, string> | undefined) ??
        {};
      const updatedPackageJson = {
        ...packageJsonUnknown,
        scripts: {
          ...existingScripts,
          ...payload.packageJsonScripts,
        },
      };

      yield* fs.writeFileString(
        packageJsonPath,
        `${JSON.stringify(updatedPackageJson, null, 2)}\n`,
      );
      yield* Effect.log('Updated package.json scripts');
    }

    // Update turbo config if provided
    if (payload.turboConfig) {
      const turboConfPathFn = (confType: 'json' | 'jsonc') =>
        path.join(WORKING_DIRECTORY, pkgPath, `turbo.${confType}`);

      const turboConfPath = yield* Effect.gen(function* () {
        if (yield* fs.exists(turboConfPathFn('jsonc')))
          return turboConfPathFn('jsonc');
        if (yield* fs.exists(turboConfPathFn('json')))
          return turboConfPathFn('json');
        return null;
      });

      if (turboConfPath) {
        const turboConfigRaw = yield* fs.readFileString(turboConfPath);
        const turboConfigUnknown = yield* Effect.try({
          try: () => JSON5.parse(turboConfigRaw) as Record<string, unknown>,
          catch: () =>
            new InternalServerError({
              message: 'Failed to parse turbo config as JSON',
            }),
        });

        // Merge tasks from payload into existing config
        const existingTasks =
          (turboConfigUnknown.tasks as Record<string, unknown> | undefined) ??
          {};
        const updatedTurboConfig = {
          ...turboConfigUnknown,
          tasks: {
            ...existingTasks,
            ...payload.turboConfig.tasks,
          },
        };

        yield* fs.writeFileString(
          turboConfPath,
          `${JSON.stringify(updatedTurboConfig, null, 2)}\n`,
        );
        yield* Effect.log('Updated turbo config');
      } else {
        yield* Effect.log('No turbo config found to update');
      }
    }

    return yield* getPackageDetails(packageName);
  });

const packagesHttpGroup = HttpApiBuilder.group(
  ApiHttpApiContract,
  'packages',
  (handlers) =>
    handlers
      .handle('ListPackages', () => lsPackages.pipe(sharedEndpointErrorMapping))
      .handle('GetPackageDetails', ({ path }) =>
        getPackageDetails(path.packageName).pipe(sharedEndpointErrorMapping),
      )
      .handle('EnsureTurboConfigUsesJsonc', ({ path }) =>
        ensureTurboConfigUsesJsonc(path.packageName).pipe(
          sharedEndpointErrorMapping,
        ),
      )
      .handle('UpdatePackageDetails', ({ path, payload }) =>
        updatePackageDetails(path.packageName, payload).pipe(
          sharedEndpointErrorMapping,
        ),
      ),
);

const docsLayer = Layer.mergeAll(
  HttpApiSwagger.layer({
    path: `${BASE_PREFIX}/docs-swagger`,
  }),
  HttpApiScalar.layer({
    path: `${BASE_PREFIX}/docs-scalar`,
  }),
  HttpApiBuilder.middlewareOpenApi({
    path: `${BASE_PREFIX}/openapi.json`,
  }),
  HttpApiBuilder.Router.use((router) =>
    router.get(
      `${BASE_PREFIX}/docs`,
      HttpServerResponse.redirect(`${BASE_PREFIX}/docs-scalar`),
    ),
  ),
);

const baseApiLayer = HttpApiBuilder.api(ApiHttpApiContract).pipe(
  Layer.provide(packagesHttpGroup),
);

export const ApiImplLive = Layer.provideMerge(docsLayer, baseApiLayer);
