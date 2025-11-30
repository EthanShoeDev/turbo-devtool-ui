# Future Feature Proposals

This document outlines potential future features for Turbo Devtools UI. These are not currently implemented but the codebase has been designed to accommodate them.

---

## Proposal 1: Editor Sorting

### Overview

Add the ability to sort items in both the package.json scripts editor and the turbo.json tasks editor.

### Sort Options

**By Name**

- Alphabetical sorting (A-Z, Z-A)
- Most useful for large configurations

**By Status**

- Issues first (errors, warnings, suggestions)
- Helps users focus on problems that need attention

**By Type**

- Group scripts by task matching status (turbo task, inherited, no task, etc.)
- Group tasks by inheritance status (local, overrides, inherited)

### Persistence Options

**UI-only sorting**

- Sort is applied only in the UI display
- Does not modify the underlying files
- Resets when the page is refreshed
- Use case: Quick scanning without side effects

**Persisted sorting**

- Actually reorders items in package.json / turbo.json files
- Changes are saved to disk
- Use case: Maintaining organized configuration files

### Implementation Considerations

1. Add sort state to the form components
2. Implement sort functions for each criterion
3. Add UI controls (dropdown or toggle buttons)
4. For persisted sorting, extend the mutation handlers to reorder the full object

---

## Proposal 2: Script/Task Repository

### Overview

A curated collection of common package.json scripts and turbo task configurations that users can add to their projects with one click.

### Script Templates

**Build Scripts**

```json
{
  "build": "tsc",
  "build:watch": "tsc --watch",
  "build:prod": "NODE_ENV=production tsc"
}
```

**Lint Scripts**

```json
{
  "lint": "eslint .",
  "lint:fix": "eslint . --fix",
  "lint:biome": "biome check .",
  "lint:biome:fix": "biome check --write ."
}
```

**Test Scripts**

```json
{
  "test": "vitest",
  "test:watch": "vitest --watch",
  "test:coverage": "vitest --coverage"
}
```

### Task Templates

**Standard Build Task**

```json
{
  "build": {
    "dependsOn": ["^build"],
    "outputs": ["dist/**"],
    "inputs": ["src/**/*.ts", "src/**/*.tsx"]
  }
}
```

**Lint Task (Transient)**

```json
{
  "lint": {
    "with": ["lint:biome", "lint:eslint"]
  }
}
```

**Test Task**

```json
{
  "test": {
    "dependsOn": ["build"],
    "cache": false
  }
}
```

### UI Design Ideas

1. **"Add from Template" Button**

   - Opens a modal/drawer with categorized templates
   - Preview before adding
   - Merge intelligently with existing scripts

2. **Search/Filter**

   - Search by name or category
   - Filter by tool (vitest, jest, eslint, biome, etc.)

3. **Community Templates**
   - Eventually support user-contributed templates
   - Rating/popularity system

---

## Proposal 3: JSONC Comment Preservation

### The Problem

Turbo supports JSONC (JSON with Comments) which is valuable for:

- Documenting task purposes
- Separating configuration sections
- Providing context for complex configurations

However, our current implementation uses JSON5 parsing which strips comments when reading and writing files.

### Recommended Comment Structure

The tool could support a standardized comment structure for turbo.jsonc:

```jsonc
{
  "extends": ["//"],

  // ===========================================
  // TASK PRESETS
  // These configurations are inherited by all packages
  // ===========================================

  "tasks": {
    // Build configuration - runs after dependencies are built
    "build": {
      "dependsOn": ["^build"],
      "outputs": ["dist/**"]
    },

    // ===========================================
    // WORKSPACE ROOT TASKS
    // These only run at the monorepo root level
    // ===========================================

    "//#lint": {
      "with": ["lint:biome", "lint:eslint"]
    }
  }
}
```

### Implementation Options

**Option A: Regex-based Approach**

- Use regex to identify and preserve comment blocks
- Fragile but works for simple cases
- Pros: No new dependencies
- Cons: May break on edge cases, complex to maintain

**Option B: AST-based with jsonc-parser**

```bash
npm install jsonc-parser
```

- Use Microsoft's `jsonc-parser` library
- Provides AST with comment positions
- Can modify AST and regenerate with comments preserved
- Pros: More robust, handles edge cases
- Cons: Additional dependency, more complex implementation

**Option C: Patch-based Editing**

- Don't parse and regenerate the entire file
- Use text patches to modify specific values
- Leave unrelated content (including comments) untouched
- Pros: Preserves formatting and comments naturally
- Cons: Complex to implement, may have edge cases with deeply nested changes

### User Opt-in

Given the complexity and risk, this feature should be:

1. **Opt-in**: Users explicitly enable comment preservation
2. **Configurable**: Allow users to define their preferred comment structure
3. **Preview**: Show a diff before saving changes to commented files

### Alternative: Documentation Generation

Instead of preserving arbitrary comments, we could:

- Ignore existing comments
- Offer a "Generate Documentation Comments" action
- Add standardized, structured comments based on our templates
- Users who want custom comments can edit the file directly

---

## Implementation Priority

Based on value and complexity:

1. **Editor Sorting** (Low complexity, Medium value)

   - Relatively straightforward to implement
   - Improves UX for large configurations

2. **Script/Task Repository** (Medium complexity, High value)

   - Requires designing template system
   - High value for onboarding and best practices

3. **JSONC Comment Preservation** (High complexity, Medium value)
   - Technically challenging
   - Important for power users
   - Should wait until core features are stable
