# KOJACHEE release process

## Create a version tag

1. Confirm the main branch CI and GitHub Pages deployment are green.
2. Open GitHub → KOJACHEE → Releases → Draft a new release.
3. Choose **Create a new tag** and use semantic versioning, for example `v0.2.0`.
4. Target the verified main commit, write release notes, and publish the release.

Publishing a `v*` tag triggers `.github/workflows/release.yml`, which rebuilds the web app from the tagged source and attaches a compressed `dist` artifact to the GitHub Release.

## Rules

- Do not tag an unverified commit.
- Do not include Supabase secrets, environment files, private customer data or local build caches in release artifacts.
- Keep the live GitHub Pages deployment on main; releases are immutable version snapshots, not a second production environment.

## Codespaces

The repository includes `.devcontainer/devcontainer.json`. Use GitHub → Code → Codespaces → Create codespace on the main branch. The environment installs dependencies with `npm ci` and forwards Vite's port 5173.
