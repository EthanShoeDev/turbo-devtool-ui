/**
 * Types for turbo task configuration
 */
export type TurboTask = {
  with?: Array<string>;
  dependsOn?: Array<string>;
  inputs?: Array<string>;
  outputs?: Array<string>;
  cache?: boolean;
  persistent?: boolean;
  env?: Array<string>;
};

export type TurboConfig = {
  tasks: Record<string, TurboTask>;
};

/**
 * Status of a script's relationship to turbo tasks
 */
export type ScriptTaskStatus =
  | 'turboTask' // Script matches a local turbo task
  | 'inherited' // Script matches an inherited task from root config
  | 'override' // Local task overrides root config
  | 'rootOnly' // Task with //#prefix (workspace root only)
  | 'noTask'; // Script has no matching turbo task

/**
 * Warning types for scripts
 */
export type ScriptWarning = 'commandChaining';

/**
 * Information about a script's turbo task status
 */
export type ScriptTaskInfo = {
  scriptName: string;
  scriptValue: string;
  status: ScriptTaskStatus;
  localTask?: TurboTask;
  inheritedTask?: TurboTask;
  tooltipText: string;
  warnings: Array<ScriptWarning>;
};

/**
 * Check if a script value contains command chaining (&&)
 */
export function hasCommandChaining(scriptValue: string): boolean {
  return scriptValue.includes('&&');
}

/**
 * Warning descriptions
 */
export const warningDescriptions: Record<ScriptWarning, string> = {
  commandChaining:
    'This script uses && to chain commands. Consider splitting into separate scripts (e.g., lint:biome, lint:jscpd) and using a transient turbo task with "with" config to control concurrency.',
};

/**
 * Analyzes scripts and their relationship to turbo tasks
 */
export function analyzeScriptTasks(
  scripts: Record<string, string>,
  localTurboConfig: TurboConfig | null,
  rootTurboConfig: TurboConfig | null,
): Array<ScriptTaskInfo> {
  const results: Array<ScriptTaskInfo> = [];
  const localTasks = localTurboConfig?.tasks ?? {};
  const rootTasks = rootTurboConfig?.tasks ?? {};

  for (const [scriptName, scriptValue] of Object.entries(scripts)) {
    const localTask = localTasks[scriptName];
    const inheritedTask = rootTasks[scriptName];
    const isRootOnlyTask = scriptName.startsWith('//#');

    let status: ScriptTaskStatus;
    let tooltipText: string;
    const warnings: Array<ScriptWarning> = [];

    // Check for command chaining anti-pattern
    if (hasCommandChaining(scriptValue)) {
      warnings.push('commandChaining');
    }

    if (isRootOnlyTask) {
      status = 'rootOnly';
      tooltipText = 'Workspace root task: runs only at monorepo root level';
    } else if (localTask && inheritedTask) {
      status = 'override';
      tooltipText =
        'Overrides root config: local turbo.json defines custom behavior for this task';
    } else if (localTask) {
      status = 'turboTask';
      tooltipText = `Local turbo task: defined in this package's turbo.json`;
    } else if (inheritedTask) {
      status = 'inherited';
      tooltipText = 'Inherited task: uses configuration from root turbo.json';
    } else {
      status = 'noTask';
      tooltipText =
        'No turbo task: this script is not configured in any turbo.json';
    }

    results.push({
      scriptName,
      scriptValue,
      status,
      localTask,
      inheritedTask,
      tooltipText,
      warnings,
    });
  }

  // Sort by status priority
  const statusOrder: Record<ScriptTaskStatus, number> = {
    override: 0,
    turboTask: 1,
    inherited: 2,
    rootOnly: 3,
    noTask: 4,
  };

  return results.sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
}

/**
 * Find tasks in turbo config that don't have matching scripts (transient tasks)
 */
export function findTransientTasks(
  scripts: Record<string, string>,
  turboConfig: TurboConfig | null,
): Array<{ taskName: string; task: TurboTask }> {
  if (!turboConfig) return [];

  const transientTasks: Array<{ taskName: string; task: TurboTask }> = [];

  for (const [taskName, task] of Object.entries(turboConfig.tasks)) {
    // Skip //#prefixed tasks as they're root-only
    if (taskName.startsWith('//#')) continue;

    if (!(taskName in scripts)) {
      transientTasks.push({ taskName, task });
    }
  }

  return transientTasks;
}

/**
 * Get tooltip descriptions for each status
 */
export const statusDescriptions: Record<ScriptTaskStatus, string> = {
  turboTask: 'Script has a matching turbo task defined locally',
  inherited: 'Script inherits task configuration from root turbo.json',
  override: 'Local turbo.json overrides the root task configuration',
  rootOnly: 'Workspace root task (runs only at monorepo root)',
  noTask: 'Script has no turbo task configured',
};

/**
 * Get badge variant for each status
 */
export const statusToBadgeVariant: Record<ScriptTaskStatus, string> = {
  turboTask: 'turboTask',
  inherited: 'inherited',
  override: 'override',
  rootOnly: 'rootOnly',
  noTask: 'noTask',
};

/**
 * Get human-readable label for each status
 */
export const statusLabels: Record<ScriptTaskStatus, string> = {
  turboTask: 'Local Task',
  inherited: 'Inherited',
  override: 'Override',
  rootOnly: 'Root Only',
  noTask: 'No Task',
};
