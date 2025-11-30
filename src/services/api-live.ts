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

// Mutable working directory - updated when user changes CWD via the UI
let workingDirectory = '/home/ethan/listening-astro';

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
  const rootFiles = yield* fs.readDirectory(workingDirectory);
  const rootPackageJsonRaw = yield* fs.readFileString(
    path.join(workingDirectory, 'package.json'),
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
        const dirPath = path.join(workingDirectory, item.path);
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
    path: workingDirectory,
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
      Command.workingDirectory(workingDirectory),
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
      path.join(workingDirectory, 'package.json'),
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
      path.join(workingDirectory, pkgPath, `turbo.${confType}`);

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
      workingDirectory,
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
      workingDirectory,
      pkgPath,
      'turbo.jsonc',
    );
    if (yield* fs.exists(turboJsoncConfigPath)) {
      yield* Effect.log('Turbo config already uses jsonc');
      return;
    }
    const turboJsonConfigPath = path.join(
      workingDirectory,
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
        workingDirectory,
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
        path.join(workingDirectory, pkgPath, `turbo.${confType}`);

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

// Filesystem handlers
const listDirectory = (dirPath: string) =>
  Effect.gen(function* () {
    yield* Effect.log(`Listing directory: ${dirPath}`);
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    // Normalize path - handle relative paths
    const absolutePath = path.isAbsolute(dirPath)
      ? dirPath
      : path.join(workingDirectory, dirPath);

    // Check if path exists
    const pathExists = yield* fs.exists(absolutePath);
    if (!pathExists) {
      return {
        path: absolutePath,
        entries: [],
      };
    }

    // Check if it's a directory
    const stat = yield* fs.stat(absolutePath);
    if (stat.type !== 'Directory') {
      return {
        path: absolutePath,
        entries: [],
      };
    }

    // List directory contents
    const files = yield* fs.readDirectory(absolutePath);

    // Get info about each entry, handling broken symlinks gracefully
    const entries = yield* Effect.all(
      files.map((name) =>
        Effect.gen(function* () {
          const entryPath = path.join(absolutePath, name);
          // Use catchAll to handle broken symlinks and other stat errors
          const statResult = yield* fs
            .stat(entryPath)
            .pipe(Effect.catchAll(() => Effect.succeed(null)));

          // If stat failed (broken symlink, permission denied, etc.), skip or mark as file
          if (!statResult) {
            return {
              name,
              isDirectory: false,
            };
          }

          return {
            name,
            isDirectory: statResult.type === 'Directory',
          };
        }),
      ),
    );

    // Sort: directories first, then alphabetically
    entries.sort((a, b) => {
      if (a.isDirectory && !b.isDirectory) return -1;
      if (!a.isDirectory && b.isDirectory) return 1;
      return a.name.localeCompare(b.name);
    });

    return {
      path: absolutePath,
      entries,
    };
  });

const getCurrentWorkingDirectory = () =>
  Effect.succeed({ path: workingDirectory });

const setWorkingDirectory = (newPath: string) =>
  Effect.gen(function* () {
    yield* Effect.log(`Setting working directory to: ${newPath}`);
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;

    // Normalize path
    const absolutePath = path.isAbsolute(newPath)
      ? newPath
      : path.resolve(newPath);

    // Check if path exists
    const pathExists = yield* fs.exists(absolutePath);
    if (!pathExists) {
      return yield* Effect.fail(
        new InternalServerError({
          message: `Path does not exist: ${absolutePath}`,
        }),
      );
    }

    // Check if it's a directory
    const stat = yield* fs.stat(absolutePath);
    if (stat.type !== 'Directory') {
      return yield* Effect.fail(
        new InternalServerError({
          message: `Path is not a directory: ${absolutePath}`,
        }),
      );
    }

    // Check if it has a turbo.json or turbo.jsonc
    const hasTurboJson = yield* fs.exists(
      path.join(absolutePath, 'turbo.json'),
    );
    const hasTurboJsonc = yield* fs.exists(
      path.join(absolutePath, 'turbo.jsonc'),
    );
    const isValidTurboWorkspace = hasTurboJson || hasTurboJsonc;

    // Update the working directory if it's a valid turbo workspace
    if (isValidTurboWorkspace) {
      workingDirectory = absolutePath;
      yield* Effect.log(`Working directory updated to: ${absolutePath}`);
    }

    return {
      path: absolutePath,
      isValidTurboWorkspace,
    };
  });

const filesystemHttpGroup = HttpApiBuilder.group(
  ApiHttpApiContract,
  'filesystem',
  (handlers) =>
    handlers
      .handle('ListDirectory', ({ urlParams }) =>
        listDirectory(urlParams.path).pipe(sharedEndpointErrorMapping),
      )
      .handle('GetCurrentWorkingDirectory', () =>
        getCurrentWorkingDirectory().pipe(sharedEndpointErrorMapping),
      )
      .handle('SetWorkingDirectory', ({ payload }) =>
        setWorkingDirectory(payload.path).pipe(sharedEndpointErrorMapping),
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
  Layer.provide(filesystemHttpGroup),
);

export const ApiImplLive = Layer.provideMerge(docsLayer, baseApiLayer);
