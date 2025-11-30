# Turbo Devtools UI

A visual configuration manager for [Turborepo](https://turbo.build/repo) monorepos. Edit your `package.json` scripts and `turbo.json` tasks with an intuitive web interface, complete with color-coded task matching and real-time sync.

## Features

### Current Features

- **Visual Configuration Editor** - Edit package.json scripts and turbo.json tasks through a clean web interface
- **Color-Coded Task Matching** - Instantly see which scripts have corresponding turbo tasks:
  - 🟢 **Green**: Script has a local turbo task
  - 🔵 **Blue**: Task inherited from root turbo.json
  - 🟠 **Orange**: Local task overrides root config
  - 🟡 **Yellow**: Workspace root task (`//#` prefix)
  - ⚪ **Gray**: Script has no turbo task configured
- **Real-Time Sync** - Changes are debounced and persisted automatically with optimistic updates
- **Quick Actions** - One-click conversion from turbo.json to turbo.jsonc for comment support
- **Multi-Package Support** - Navigate between all packages in your monorepo
- **Contextual Tips** - Helpful guidance for turbo configuration best practices

### Planned Features

- **Task Dependency Graph** - Visual graph showing task dependencies across packages
- **File Inputs/Outputs Explorer** - See which files match turbo config glob patterns
- **CLI Tool** - Run as `npx turbo-devtools-ui` in any Turborepo project

## Tech Stack

- **[TanStack Start](https://tanstack.com/start)** - Full-stack React framework
- **[TanStack DB](https://tanstack.com/db)** - Reactive data layer with optimistic updates
- **[Effect](https://effect.website)** - Type-safe functional effects for API layer
- **[Tailwind CSS v4](https://tailwindcss.com)** - Utility-first styling
- **[shadcn/ui](https://ui.shadcn.com)** - Accessible UI components

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) (recommended) or Node.js 18+
- A Turborepo monorepo to manage

### Installation

```bash
# Clone the repository
git clone https://github.com/your-username/turbo-devtool-ui.git
cd turbo-devtool-ui

# Install dependencies
bun install

# Start development server
bun run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the app.

### Configuration

By default, the app reads from a hardcoded workspace path. In the future, this will be configurable via CLI arguments when running as an npm package.

## Development

```bash
# Start development server with hot reload
bun run dev

# Run linting and type checking
bun run lint

# Build for production
bun run build

# Run tests
bun run test
```

## Project Structure

```
src/
├── components/
│   ├── ui/              # shadcn/ui components
│   ├── page-header.tsx  # App header with CWD display
│   ├── quick-actions.tsx # Actionable fixes panel
│   ├── script-task-row.tsx # Color-coded script row
│   └── tips-card.tsx    # Contextual tips components
├── lib/
│   ├── utils.ts         # Utility functions
│   └── task-matching.ts # Script/task correlation logic
├── routes/
│   └── index.tsx        # Main page component
└── services/
    ├── api-contract.ts  # API type definitions
    ├── api-live.ts      # API implementation
    └── client-runtime.ts # TanStack DB collections
```

## Contributing

We welcome contributions! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

### Quick Start for Contributors

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/my-feature`
3. Make your changes
4. Run `bun run lint` to ensure code quality
5. Commit with a descriptive message
6. Push and open a pull request

## License

MIT License - see [LICENSE](LICENSE) for details.

## Acknowledgments

- [Turborepo](https://turbo.build/repo) team for the amazing build system
- [TanStack](https://tanstack.com) for the excellent React libraries
- [shadcn](https://twitter.com/shadcn) for the beautiful UI components
