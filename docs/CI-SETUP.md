# CI and branch protection setup

This repository runs CI on pushes and pull requests targeting `main` and
`feat/**`. Keep these status checks required on both target patterns. The
backend check uses Postgres 16; do not allow it to fall back to SQLite.

## Create the protection rules

Repeat these steps for `main` and `feat/*`:

1. Open the repository on GitHub and select **Settings**.
2. Under **Code and automation**, select **Branches**.
3. Under **Branch protection rules**, select **Add branch protection rule**.
4. Enter the branch pattern (`main` for the first rule and `feat/*` for the
   second).
5. Enable **Require a pull request before merging**. Require at least one
   approval if the team has another reviewer available.
6. Enable **Require status checks to pass before merging**. Save the rule once,
   wait for a CI run to publish its checks, then edit the rule and select these
   exact check names:
   - `Backend (Postgres)`
   - `Frontend`
   - `Frontend E2E (Playwright)`
   - `Security checks`
   - `CodeQL`
7. Enable **Require branches to be up to date before merging** so a green
   result applies to the latest base branch.
8. Enable **Require conversation resolution before merging**.
9. Leave **Allow force pushes** and **Allow deletions** disabled. Enable
   **Do not allow bypassing the above settings** if administrators should follow
   the same gates.
10. Select **Create rule** / **Save changes**.

GitHub may display a slightly different menu for rulesets. If using a ruleset,
create one targeting the default branch and another targeting `feat/**`, then
configure the same pull-request and required-check rules. Check names are
case-sensitive; select the names shown by the completed workflow, not a step
name.

## CI gates

- Backend: Postgres 16 tests, payment-code coverage at least 85%, Django checks,
  production deploy check, migration drift, backup/restore drill, and staging
  manifest validation.
- Frontend: dependency audit (high/critical fail), TypeScript, ESLint, Vitest
  coverage thresholds, brand/motion checks, and production build.
- Playwright: mocked payment and staff/browser workflows.
- Security checks: high-severity Bandit findings, Python dependency advisories,
  and Gitleaks.
- CodeQL: Python and JavaScript/TypeScript analysis, also on a weekly schedule.

Branch protection is a GitHub repository setting and cannot be enabled by a
local code change. The repository owner must create and verify these rules.
