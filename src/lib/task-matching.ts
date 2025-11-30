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
  extends?: Array<string>;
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
 * Status of a turbo task's relationship to root config
 */
export type TurboTaskStatus =
  | 'local' // Task defined only locally
  | 'inherits' // Task inherits from root (no local override)
  | 'overrides' // Task overrides root config
  | 'rootTask'; // Task in root config (not in package)

/**
 * Warning types for scripts
 */
export type ScriptWarning = 'commandChaining';

/**
 * Warning types for turbo config
 */
export type TurboConfigWarning =
  | 'missingExtends' // Package turbo.json missing "extends": ["//"]
  | 'invalidExtends'; // Package turbo.json has extends but not ["//"]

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
 * Information about a turbo task's status
 */
export type TurboTaskInfo = {
  taskName: string;
  task: TurboTask;
  status: TurboTaskStatus;
  rootTask?: TurboTask;
  tooltipText: string;
};

/**
 * Issues detected in turbo config
 */
export type TurboConfigIssue = {
  type: TurboConfigWarning;
  message: string;
  severity: 'error' | 'warning';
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
 * Turbo config warning descriptions
 */
export const turboConfigWarningDescriptions: Record<
  TurboConfigWarning,
  string
> = {
  missingExtends:
    'Package turbo.json must include "extends": ["//"] to inherit from the root config. Without this, turbo will report an error.',
  invalidExtends:
    'Package turbo.json should use "extends": ["//"] to extend the root workspace config.',
};

/**
 * Check turbo config for issues
 */
export function checkTurboConfigIssues(
  turboConfig: TurboConfig | null,
  isWorkspaceRoot: boolean,
): Array<TurboConfigIssue> {
  const issues: Array<TurboConfigIssue> = [];

  // Root config doesn't need extends
  if (isWorkspaceRoot || !turboConfig) {
    return issues;
  }

  // Check for missing or invalid extends
  if (!turboConfig.extends || turboConfig.extends.length === 0) {
    issues.push({
      type: 'missingExtends',
      message: turboConfigWarningDescriptions.missingExtends,
      severity: 'error',
    });
  } else if (!turboConfig.extends.includes('//')) {
    issues.push({
      type: 'invalidExtends',
      message: turboConfigWarningDescriptions.invalidExtends,
      severity: 'warning',
    });
  }

  return issues;
}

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
 * Analyze turbo tasks and their relationship to root config
 */
export function analyzeTurboTasks(
  localTurboConfig: TurboConfig | null,
  rootTurboConfig: TurboConfig | null,
  isWorkspaceRoot: boolean,
): Array<TurboTaskInfo> {
  const results: Array<TurboTaskInfo> = [];

  if (isWorkspaceRoot) {
    // For root config, show all tasks as root tasks
    const rootTasks = rootTurboConfig?.tasks ?? {};
    for (const [taskName, task] of Object.entries(rootTasks)) {
      results.push({
        taskName,
        task,
        status: 'rootTask',
        tooltipText: 'Root task: defines default behavior for all packages',
      });
    }
  } else {
    // For package config, compare against root
    const localTasks = localTurboConfig?.tasks ?? {};
    const rootTasks = rootTurboConfig?.tasks ?? {};

    for (const [taskName, task] of Object.entries(localTasks)) {
      const rootTask = rootTasks[taskName];

      if (rootTask) {
        results.push({
          taskName,
          task,
          status: 'overrides',
          rootTask,
          tooltipText:
            'Overrides root config: this package has custom task configuration',
        });
      } else {
        results.push({
          taskName,
          task,
          status: 'local',
          tooltipText: 'Local task: defined only in this package',
        });
      }
    }
  }

  // Sort by status priority
  const taskStatusOrder: Record<TurboTaskStatus, number> = {
    overrides: 0,
    local: 1,
    inherits: 2,
    rootTask: 3,
  };

  return results.sort(
    (a, b) => taskStatusOrder[a.status] - taskStatusOrder[b.status],
  );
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
 * Get badge variant for turbo task status
 */
export const turboTaskStatusToBadgeVariant: Record<TurboTaskStatus, string> = {
  local: 'turboTask',
  inherits: 'inherited',
  overrides: 'override',
  rootTask: 'rootOnly',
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

/**
 * Get human-readable label for turbo task status
 */
export const turboTaskStatusLabels: Record<TurboTaskStatus, string> = {
  local: 'Local',
  inherits: 'Inherits',
  overrides: 'Overrides',
  rootTask: 'Root Task',
};

/**
 * Collect all issues from scripts and turbo config for LLM prompt generation
 */
export type CollectedIssue = {
  type: 'script' | 'turboConfig';
  severity: 'error' | 'warning' | 'info';
  message: string;
  context?: string;
};

export function collectAllIssues(
  scripts: Record<string, string>,
  localTurboConfig: TurboConfig | null,
  rootTurboConfig: TurboConfig | null,
  isWorkspaceRoot: boolean,
): Array<CollectedIssue> {
  const issues: Array<CollectedIssue> = [];

  // Check turbo config issues
  const configIssues = checkTurboConfigIssues(
    localTurboConfig,
    isWorkspaceRoot,
  );
  for (const issue of configIssues) {
    issues.push({
      type: 'turboConfig',
      severity: issue.severity,
      message: issue.message,
    });
  }

  // Check script issues
  const scriptAnalysis = analyzeScriptTasks(
    scripts,
    localTurboConfig,
    rootTurboConfig,
  );

  for (const script of scriptAnalysis) {
    // Command chaining warnings
    if (script.warnings.includes('commandChaining')) {
      issues.push({
        type: 'script',
        severity: 'warning',
        message: `Script "${script.scriptName}" uses command chaining (&&)`,
        context: warningDescriptions.commandChaining,
      });
    }

    // Scripts without turbo tasks
    if (script.status === 'noTask') {
      issues.push({
        type: 'script',
        severity: 'info',
        message: `Script "${script.scriptName}" has no corresponding turbo task`,
        context:
          'Consider adding a turbo task for this script to enable caching and proper dependency management.',
      });
    }
  }

  return issues;
}
