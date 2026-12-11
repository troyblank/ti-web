# TI Web

Web frontend for **TI (Troy Intelligence)** — a self-hosted personal AI for asking questions about uploaded PDF documents.

This app talks to the [`ti`](https://github.com/troyblank/ti) API. See [`PLAN.md`](https://github.com/troyblank/ti/blob/main/PLAN.md) in that repository for the roadmap.

## Global Requirements

* nvm
* A running `ti` API (see the `ti` README)

## Setup

1. run `nvm use`
2. run `yarn install`
3. copy `.env.example` to `.env` and set the variables below
4. run `yarn start`

Open `http://localhost:5173`. The home page lists your projects, with an **Add project** button that opens the new project form (`/projects/new`). Click a project to open its page (`/projects/<id>`), where you can upload PDFs and see the ones already uploaded, with their page counts and sizes. Each PDF has a **Delete** button that asks to confirm first, then removes it from the project. Every page also shows the result of calling the API's `/health` endpoint.

Pages use real URLs (via React Router), so a static host must serve `index.html` for unknown paths, or opening `/projects/new` directly will 404. Vite's dev server already does this.

The `ti` API must allow this app's origin via its `CORS_ORIGIN` variable (e.g. `CORS_ORIGIN=http://localhost:5173`).

## Environment variables

| Variable | Required | Default | Description |
| -------- | -------- | ------- | ----------- |
| `VITE_TI_API_URL` | For `yarn build` | `http://localhost:3000` (dev server only) | Base URL of the `ti` API, without a trailing slash. Baked into the bundle at build time; `yarn build` fails if it is not set. |

## Commands

| Command         | Result                                             |
| --------------- | -------------------------------------------------- |
| yarn start      | Runs the Vite dev server.                          |
| yarn build      | Type-checks and builds a production bundle to `dist/`. |
| yarn preview    | Serves the production bundle locally.              |
| yarn lint       | Checks repo for any lint or tsc issues.            |
| yarn test       | Runs unit tests with coverage (100% threshold).    |
| yarn test:watch | Runs unit tests in watch mode.                     |

## UI components

Interface elements come from [shadcn/ui](https://ui.shadcn.com) on Tailwind CSS v4. Their source is copied into `src/components/ui/`, so it is ours to edit, but it is excluded from test coverage. Add more with `npx shadcn@latest add <component>`; settings live in `components.json`. Import them with the `@/` alias (`@/components/ui/button`), which points at `src/`.

## Project structure

```text
src/
  main.tsx              # entrypoint
  App.tsx               # top-level layout
  index.css             # Tailwind and shadcn theme
  config.ts             # reads VITE_* env
  api/
    health.ts           # fetchHealth() → GET {TI_API_URL}/health
    request.ts          # requestJson(): shared fetch, timeout and error handling
    projects.ts         # listProjects() / getProject() / createProject() → {TI_API_URL}/api/projects
    documents.ts        # listDocuments() / uploadDocument() / deleteDocument() → a project's /documents
  pages/
    ProjectsPage/       # home: project list and the Add project button
    NewProjectPage/     # /projects/new: the create project form
    ProjectPage/        # /projects/:projectId: upload form and the project's PDFs
  components/
    ui/                 # shadcn/ui components (copied in, not unit tested)
    CreateProjectForm/  # form to create a project
    ProjectList/        # loads and shows the projects
    UploadDocumentForm/ # picks and uploads a PDF into a project
    DocumentList/       # loads and shows a project's PDFs, with delete
    HealthStatus/       # displays the API health result
  lib/
    utils.ts            # shadcn's cn() class helper
  utils/                # small shared helpers
```
