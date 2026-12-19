# Contributing

- **Issues are welcome**: bug reports, questions and ideas, at [GitHub Issues](https://github.com/yacchi/session-workspace/issues).
- **Pull requests are not accepted.** Only the maintainer and Dependabot can open them, which the repository setting enforces. This keeps code from outside out of an extension that handles AWS sign-in.
- A fix prompted by an issue is written by the maintainer, and the reporter is credited with `Co-authored-by`.
- Report vulnerabilities privately through [GitHub private vulnerability reporting](https://github.com/yacchi/session-workspace/security/advisories/new), not in issues. See [SECURITY.md](./SECURITY.md).

## Testing policy

- Every change to behavior comes with automated tests in `tests/`, in the same commit. A bug fix adds a test that fails without the fix.
- `pnpm run check` (format, lint, type check, tests, build) must pass before a change is merged, and CI runs it on every push to `main`.

To build and check the code, see "Build from source" in [README.md](./README.md).
