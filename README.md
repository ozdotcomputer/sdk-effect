# sdk-effect

Effect `HttpApi` definitions for the Oz `/v1` wire. The contract moves here
piece by piece. Once it has, this package generates the OpenAPI spec and the
conformance fixtures that the other official clients (`sdk-ts`, `sdk-go`)
test against.

```sh
pnpm add @ozdotcomputer/sdk-effect effect
```

## What is here

- `/v1` errors: every error is RFC 9457 `application/problem+json` with a
  stable `type` and `code`. Clients branch on `code`, never on `title` or
  `detail`.
- `V1Problems`: the middleware tag a `/v1` group adds so its spec lists every
  problem.
- `Deprecation` and `deprecationHeaders`: `Deprecation` (RFC 9745), `Sunset`
  (RFC 8594) and `Link` headers for deprecated endpoints.

Device ingest endpoints, MCP types, the OpenAPI document and the fixtures are
added as each one is ready.

## Compatibility

The spec has its own semver, starting at `1.0.0`. Changes inside `v1` are
additive only: new endpoints, optional fields, new enum values. Clients must
ignore unknown fields and tolerate unknown enum values. Breaking changes go to
`/v2`, served next to `/v1` for at least six months.

Fixes go to the latest release only.

## What we collect

- What this code sends: only what you configure, to the runtime you point it
  at, plus a `User-Agent` naming the client and version.
- What it never sends: no telemetry, no analytics, nothing to third parties.
- What happens on our side: server-side metrics only, never transcript text or
  audio.

Full text: <https://oz.computer/what-we-collect>.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Contract changes start with an issue.
Commits need a DCO sign-off. Security reports go through
[SECURITY.md](SECURITY.md), not public issues.

## License

Apache 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).

<!-- DCO test, do not merge -->
