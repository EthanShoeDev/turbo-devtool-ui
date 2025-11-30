# Contributing to Turbo Devtools UI

Thank you for your interest in contributing to Turbo Devtools UI! This document provides guidelines and instructions for contributing.

## Development Setup

### Prerequisites

- [Bun](https://bun.sh) v1.0+ (recommended) or Node.js 18+
- Git

### Getting Started

1. **Fork and clone the repository**

   ```bash
   git clone https://github.com/YOUR_USERNAME/turbo-devtool-ui.git
   cd turbo-devtool-ui
   ```

2. **Install dependencies**

   ```bash
   bun install
   ```

3. **Start the development server**

   ```bash
   bun run dev
   ```

   The app will be available at [http://localhost:3000](http://localhost:3000).

## Project Architecture

### Tech Stack

- **Frontend Framework**: TanStack Start (React-based full-stack framework)
- **State Management**: TanStack DB with optimistic updates
- **API Layer**: Effect-TS with HttpApi
- **Styling**: Tailwind CSS v4 + shadcn/ui components
- **Build Tool**: Vite

### Key Directories

```
src/
├── components/     # React components
│   └── ui/        # shadcn/ui base components
├── lib/           # Utility functions and helpers
├── routes/        # TanStack Router pages
└── services/      # API contracts and implementations
```

### Data Flow

1. **API Contract** (`services/api-contract.ts`) - Defines the API schema using Effect Schema
2. **API Implementation** (`services/api-live.ts`) - Implements the API handlers
3. **Client Runtime** (`services/client-runtime.ts`) - TanStack DB collections for client-side state
4. **UI Components** - React components that consume collections via `useLiveQuery`
