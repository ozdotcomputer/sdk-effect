/**
 * Effect `HttpApi` definitions for the Oz `/v1` wire.
 *
 * Definition modules only: groups, middleware tags and wire errors. No live
 * layers or handlers. An endpoint joins only when it is typed (no
 * `Schema.Unknown`), runtime-neutral in naming, and mounted on `/v1`.
 *
 * Planned modules, each added by its own change:
 * - device ingest group: `/v1/audio`, `/v1/transcripts`, `/v1/device/heartbeat`,
 *   `/v1/device/config`, with bearer device-token auth
 * - MCP tool and token `scope` types
 * - the `OzV1Api` composition, `openapi/v1.json` and conformance fixtures
 */
export * from "./problems.ts";
