# Hosting applications

A host (Blank Slate, a script or a person) runs `tools/apps.ts` from the monorepo root to create, run, record and remove applications. This page is the tool's contract. The [app creation specification](../../openspec/specs/product/foundation/app-creation/spec.md) owns the requirements; [staging choices](staging-choices.md) records why the contract looks like this.

Run commands as `node node_modules/tsx/dist/cli.mjs --tsconfig tsconfig.base.json tools/apps.ts <command>` or `npm run app:<command> --`. Commands that answer with data print one JSON value on standard output; progress and the output of the tools they run go to standard error. A failure exits non-zero with its message on standard error.

## Layout

An application is `apps/<id>/`: `web/` (React/Vite), `api/` (NestJS), `libs/{api,frontend/feature,frontend/data-access,frontend/api-client}`, `AGENTS.md`, `README.md`, `.gitignore`, `foundation.json` and its own `.git`. The monorepo's Git hides the directory. Nx project names are `<id>-web`, `<id>-api`, `<id>-feature`, `<id>-feature-api`, `<id>-api-client` and `<id>-data-access`, tagged `scope:<id>`; build output is `dist/apps/<id>-{web,api}`.

## Environment

| Setting | Meaning |
| --- | --- |
| `POSTGRES_ADMIN_URL` | Admin connection used to create and remove application databases and to check that an identifier is free on the server. A created application's `DATABASE_URL` names this server's host and port. Application processes never receive it |
| `APP_PORTS` | `<first>-<last>`, default `4500-65535`. Ports are chosen only in this range. Several monorepos on one machine each need their own disjoint range |
| `APP_SPARES` | How many prepared, running applications to keep, default 1. Each running application holds roughly 700 MB |

## Commands

| Command | Prints | Notes |
| --- | --- | --- |
| `prepare` | nothing | Prepares applications until `APP_SPARES` are ready |
| `create [title]` | `{ id, title, web, api, prepared, started }` | Claims a prepared, running application, titles it, records it locally and prepares a replacement in the background |
| `fork <id> <commit> [title]` | as `create` | A new application with `<id>`'s files at `<commit>`, under its own id, ports and database (migrated), with a history of its own |
| `start <id> --background` | `{ id, web, api }` | Returns when the servers answer; on failure prints the last 20 lines of `.apps/<id>.log` to standard error. Without `--background` it supervises in the foreground |
| `stop <id>...` | nothing | Stops the servers this tool started |
| `save <id> [message] [--local]` | `{ id, commit, shared, pinned, sync? }` | Order: commit changed shared files to the monorepo as `Shared: <message> (<id>)`; write `foundation.json` and commit the application (`commit` is null when nothing changed); when the shared commit moved, commit the new pin in every other application (`pinned`). Without `--local`, then `sync` |
| `push [id...]` | `{ apps: [{ id, state, reason? }], shared }` | Without ids, every application with an `origin`. `state` is `no-remote`, `pushed`, `behind` (the remote has commits the application lacks; nothing pushed) or `failed` with the reason. Never changes working files. `shared` is the monorepo's own push, or null without an `origin` |
| `sync <id>` | `{ id, state, integrated, files, reason }` | Fetches `origin`, merges commits the application lacks, then pushes. `state` is `no-remote`, `pushed`, `behind`, `conflict` (merge aborted, files unchanged, `files` lists the conflicts) or `failed` (including uncommitted changes). `integrated` is the merge or fast-forward commit, or null |
| `check <id>` | tool output | Lint and typecheck of `tag:scope:<id>` with `--exclude-task-dependencies` (writes no file), then Stylelint on `apps/<id>/**/*.css`. Exit status is the result |
| `remove <id>` | nothing | Servers, role and database, directory, repository and build output |

Mutating commands (`create`, `fork`, `save`, `push`, `sync`, `remove`) change Git state in the monorepo and in several applications. The tool takes no lock for them; a host that may run two at once in one monorepo serializes them.

## Remotes

Attach a remote with `git remote add origin <url>` inside `apps/<id>`. A host that clones this repository to make a staging monorepo renames the foundation's remote (`git remote rename origin upstream`), so pushing shared commits never targets Application Foundation's own repository; without an `origin`, `foundation.json` names the monorepo's local path.

## Building from an application's repository

```sh
node node_modules/tsx/dist/cli.mjs tools/assemble.ts <application repository> <commit> <empty directory> [--foundation <path or URL>]
```

It clones the shared foundation at the revision `foundation.json` names, with the application at `apps/<app>`, and installs and builds nothing. In the result, run `npm ci`, then `APP=<app> npm run package:api` and `npx nx build <app>-web`, or build `deploy/api.Dockerfile` and `deploy/web.Dockerfile` with `--build-arg APP=<app>`. See [deployment guidance](deployment.md).
