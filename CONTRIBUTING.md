# Contributing to BoxSuite

Thanks for helping. BoxSuite is a static Next.js app: everything runs in the browser, so there is no backend or secret to set up.

## Local development

Requires Node.js 22 (the version CI uses).

```bash
npm install
npm run dev        # http://localhost:3000
```

## Before you open a pull request

Run the same checks CI runs, in this order:

```bash
npm run lint
npm run typecheck
npm run test:fast  # unit tests (seconds)
npm run test:slow  # headline benchmark + ML metric locks (about a minute)
npm run build
npm run test:e2e   # Playwright (first time: npx playwright install chromium)
```

If you change the engine (`src/engine/`), also run `npm run benchmark`. If a published number changes, update `docs/DEVPOST_SUBMISSION.md`, `docs/RESULTS_DETAIL.md`, `README.md` and the snapshot in `tests/slow/headlineSnapshot.test.ts` in the same pull request, and explain why it changed.

If you change the size estimator, run `npm run train:dims` and commit the regenerated `public/data/dim-model.json`; the test suite checks that the published metrics match the code.

## Pull request guidelines

- Keep each PR to one change, with a short description of what and why.
- Add or update tests for behaviour changes.
- Match the existing style: strict TypeScript, no silent failures (surface errors to the user), English and 繁體中文 strings in `src/i18n/translations.ts`.
- Don't add claims to the UI or docs that the code doesn't measure.
- Use [Conventional Commits](https://www.conventionalcommits.org/) prefixes (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`).

## Reporting issues

Open a GitHub issue with the steps to reproduce, the dataset or CSV you used (if you can share it), and what you expected.
