# Contributing

Thanks for helping. PRs are welcome.

## Contract changes start with an issue

This package defines the public `/v1` wire. Any change to an endpoint, schema,
error or header changes what every client and runtime must accept. Open an
issue first and describe the change and who needs it. A maintainer labels it
`needs-spec` until the shape is agreed. PRs that change the contract without an
agreed issue are closed with a pointer back to the issue.

Inside `v1` only additive changes are accepted: new endpoints, optional fields
and new enum values.

Docs fixes, tests and tooling changes do not need an issue.

## Generated code

`openapi/` and the conformance fixtures, once added, are generated from `src/`.
Do not edit them by hand. Change the source and run the generator.

The clients in `sdk-ts` and `sdk-go` are generated from the spec this repo
releases. PRs that edit their generated code are closed with thanks and a
pointer here.

## Sign your commits (DCO)

Every commit needs a `Signed-off-by` line certifying the
[Developer Certificate of Origin](https://developercertificate.org/):

```sh
git commit -s
```

The DCO check blocks merges without it. There is no CLA.

## Local checks

Node 26 and pnpm 11:

```sh
pnpm install
pnpm check   # lint, typecheck, tests
pnpm build
```

## Questions

Ask in the Discord for preview builders: https://discord.gg/BMjMadg2V2. GitHub issues are
for bugs and feature requests.

## Conduct

This project follows the [Contributor Covenant](CODE_OF_CONDUCT.md).
