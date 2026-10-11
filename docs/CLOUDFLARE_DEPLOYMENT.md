# GitHub + Cloudflare deployment

## Current setup

- Repository: `https://github.com/yaohai-wang/portfolio-website` (private).
- Production branch: `main`. Development branch: `dev`.
- Pages project: `yaohai-portfolio`.
- New production API: `kai-portfolio-api`; new preview API: `kai-portfolio-api-dev`.
- The older Sites project and `kai-desk-chat` Worker are separate and must not be overwritten.
- Custom domain: `youkai-ou.com`, purchase confirmed by the user on 2026-10-11. Canonical host: `https://youkai-ou.com`; `www` redirects to it.
- The configuration below is live; see the dated verification record for tested commits and behavior.

## Local development and publishing

Use Node 22. `npm run dev` keeps the existing development server and source pages; open `/desk-universes.html` for the desk and `/` for the original character homepage.

```sh
node scripts/check.mjs
node --test tests/*.test.mjs
DEPLOY_BRANCH=dev node scripts/build-pages.mjs
```

Publishing directory: `.cloudflare/site/`. It contains a copy of the existing static files, with the desk at `/` and the previous character homepage at `/profile`. The old character entry redirects to the preserved profile page. Original artwork stays byte-identical. Public API configuration is selected from `deployment/environments.json`; all non-main branches use preview. A conflicting environment override fails the build. No API key belongs in this JSON or browser JavaScript.

## Pages Git integration

Create a Git-integrated Pages project (not Direct Upload), using the existing private repository:

| Setting | Value |
| --- | --- |
| Production branch | `main` |
| Preview branches | `dev` |
| Framework preset | None |
| Root directory | repository root |
| Node version | 22, from `.node-version` |
| Build command | `node scripts/check.mjs && node --test tests/*.test.mjs && node scripts/build-pages.mjs` |
| Output directory | `.cloudflare/site` |

Pages sets `CF_PAGES_BRANCH`; only `main` selects the production API. A failing check/test stops that deployment. Keep the same Pages project across releases so its primary hostname and later custom domain remain stable.

## Independent Worker builds

Connect both new Workers to the same GitHub repository through Cloudflare Workers Builds. This keeps deployment credentials inside Cloudflare; do not copy local Wrangler OAuth credentials into GitHub.

| Setting | Production API | Preview API |
| --- | --- | --- |
| Worker name | `kai-portfolio-api` | `kai-portfolio-api-dev` |
| Production branch for this Worker | `main` | `dev` |
| Other branch builds | disabled | disabled |
| Build command | `node scripts/check.mjs && node --test tests/*.test.mjs` | same |
| Deploy command | `npx wrangler@4.149.0 deploy --config workers/desk-chat/wrangler.production.jsonc` | `npx wrangler@4.149.0 deploy --config workers/desk-chat/wrangler.preview.jsonc` |

Cloudflare's build service creates/manages its build token after account authorization. Do not additionally enable a second deployment workflow for the same Worker. The GitHub Actions workflow performs checks only; each Cloudflare deployment also runs checks before publishing.

Production accepts only explicitly listed website origins. Preview accepts the stable `dev` alias and HTTPS deployment subdomains of this Pages project, never other Pages projects. AI bindings, Worker names, rate-limit namespaces and cache origins are separate. AI free allocation is shared at the Cloudflare account level. The process-local daily request counter is a best-effort guard, not a global billing cap.

## Release procedure

1. Work in `dev`, run checks, commit and push.
2. Verify the dev Pages URL and its independent API.
3. Open a PR from `dev` into `main`; inspect both GitHub checks and preview behavior.
4. Merge only an approved release. Pages and the production Worker rebuild from `main` automatically.
5. Verify the live homepage and API. The two deploys are separate, not an atomic release; keep API changes backward-compatible until both finish.

Private GitHub Free repositories may not support enforced branch-protection rules. Branch routing still prevents dev deployments from selecting production, but maintain the PR release process and do not push changes directly to main. Do not upgrade a plan without user approval.

## Domain and HTTPS

After the user purchases their chosen domain, add the apex and `www` in Pages Custom domains. Keep them pointed at the production project, never a preview deployment. Configure a Cloudflare redirect from `www` to `https://<apex>` using HTTP 301, preserving path/query; enable HTTPS redirects after certificate activation. Verify both hosts and HTTP/HTTPS before placing the URL in a résumé. Do not publish guessed or unpaid domain names in canonical metadata.

Add the actual apex to the production Worker's `ALLOWED_ORIGINS` and deploy through main before enabling the domain. The preview Worker must not accept the production origin.

## Files, privacy and existing behavior

- Track `dist/`, editable scripts, tests, deployment configuration and source documentation.
- Ignore real `.env*` / `.dev.vars*`, `.wrangler`, `.cloudflare`, `.openai`, development logs/work folders, downloaded archives and generated art/model sources. Keep editable art scripts/notes. Ignoring files does not delete them locally.
- Generated public output excludes internal Markdown production notes. It is checked for sensitive file types, credential patterns and Pages size/count limits.
- A private source repository does not make the published website private. Public HTML, JavaScript and images are readable by visitors. The production site is intended for HR access without sign-in.
- Gallery photos remain per-browser IndexedDB data and are not uploaded. Changing domain creates a different browser-storage origin. A shared public portfolio gallery would be a separate future feature.
- News/weather are third-party sources; stale or unavailable data must remain visibly labeled.

## Verification record

2026-10-11: private repository created; both main and dev pushed at initial commit `30c007c`. Local checks and 111 tests passed. All 285 original public files retain their pre-deployment hashes.

Both new API Workers have been deployed independently using the existing Wrangler authorization. Production version: `a56542a6-03b1-4f77-a73f-570d2e8aef76`; preview version: `f073249a-b0b4-493e-bdf0-4d812673f4cb`. Preview status endpoint reports its native Workers AI binding as configured.

Cloudflare's GitHub App authorization and domain ownership are confirmed. Pages production at `https://youkai-ou.com` and preview at `https://dev.yaohai-portfolio.pages.dev` return the desk homepage. Production and preview Workers are connected to native Builds on main and dev respectively, with other-branch builds disabled. The user approved Cloudflare's managed default build token; the same token is reused inside Cloudflare and never copied to GitHub or client code.

The apex certificate is active. A Cloudflare Single Redirect named `Portfolio canonical HTTPS address` redirects www (HTTP or HTTPS) and apex HTTP to `https://youkai-ou.com`, preserving the path and query string with HTTP 301. Both hostnames have Pages custom-domain records. Domain registration expires on 2027-10-11; keep ownership renewed.

GitHub's manually dispatched validation passed for `6a4b1cc`; Cloudflare's dev build also succeeded. PR #1 was merged to main as `10546790fa4969949bd586e97c2efc431a3ceea9`. Its automatic production Pages deployment `aa0b0110-2dad-4d00-8d08-1c6fa9acb375` and API build `4b9c3d3a-eb3b-4b67-a866-297eb8ad532a` both succeeded. A dev push also automatically built preview Pages `b8533121-7b44-49c4-a65a-bf07bba7a7e6` and API build `5def921a-eeeb-467c-992c-4fbbeee47780`; it did not rebuild the production API.

Browser checks: real AI replies on both preview and custom production domain; live weather and news; photo-album entry; scene-style switching; returning to the desk; desktop and 390×844 mobile layout. New-origin photo albums start empty because storage remains browser-local. Both public homepages match the original desk HTML; the original character homepage is retained at `/profile`.

HTTPS returns 200. HTTP apex, HTTP www and HTTPS www return 301 to the canonical HTTPS host, preserving a tested `/profile?source=resume` path and query. Production CORS accepts the custom domain and rejects dev; preview accepts dev and rejects the production domain. Public `.env`, server-source paths and missing assets return 404. Original artwork and UI files were not modified; the running local development server independently refreshed `dist/data/desk-weather.json`, which was left uncommitted. No paid Workers plan is enabled.

## Official references

- https://developers.cloudflare.com/pages/configuration/git-integration/
- https://developers.cloudflare.com/pages/configuration/branch-build-controls/
- https://developers.cloudflare.com/workers/ci-cd/builds/
- https://developers.cloudflare.com/pages/configuration/custom-domains/
