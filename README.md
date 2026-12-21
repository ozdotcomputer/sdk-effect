# sdk-effect

Effect `HttpApi` definitions for the Oz `/v1` wire. This package generates
the OpenAPI spec and the conformance fixtures that the other official clients
(`sdk-ts`, `sdk-go`) test against.

```sh
pnpm add @ozdotcomputer/sdk-effect effect
```

## What is here

- `DeviceV1Group`: device ingest. `POST /v1/audio` (multipart audio plus
  `meta`), `POST /v1/transcripts` (turns transcribed by the sender),
  `PUT /v1/device/heartbeat` and `GET /v1/device/config`.
- `DeviceBearerAuth` and `DevicePrincipal`: the device token rides as
  `Authorization: Bearer`. The runtime behind the URL owns the device, so no
  runtime id is on the wire.
- `/v1` errors: every error is RFC 9457 `application/problem+json` with a
  stable `type` and `code`. Clients branch on `code`, never on `title` or
  `detail`.
- `V1Problems`: the middleware tag a `/v1` group adds so its spec lists every
  problem.
- `Deprecation` and `deprecationHeaders`: `Deprecation` (RFC 9745), `Sunset`
  (RFC 8594) and `Link` headers for deprecated endpoints.

MCP types are added when the MCP is documented.

## Spec and fixtures

`openapi/v1.json` is the OpenAPI document and `fixtures/` holds conformance
bodies encoded through the contract. Both ship in the npm package and as
release assets. `pnpm contract` writes them and `pnpm contract:check` fails
when they are stale.

After a release attaches them, the `Clients` workflow opens a PR in `sdk-ts`,
`sdk-go` and `docs` that copies them, so each client's CI runs the fixtures.
Each client merges and releases on its own schedule. A prerelease skips npm
and opens draft PRs, to test the path.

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
