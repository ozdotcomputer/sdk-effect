import { Schema } from "effect";
import { HttpApi, OpenApi } from "effect/http-api";
import {
  AudioMeta,
  AudioUploaded,
  DeviceV1Group,
  TranscriptsAccepted,
  TranscriptsPayload,
} from "./device.ts";
import { ConflictProblem } from "./problems.ts";

/**
 * `/v1` conformance fixtures: bodies encoded through the contract. Clients
 * decode the response fixtures and match their request encoding against the
 * request fixtures. Examples fill every optional field so each client field
 * has a key to match.
 */
export const v1ContractFixtures = (): Readonly<Record<string, unknown>> => ({
  // Request body for the `meta` part of `POST /v1/audio`: a client's encoding must match these keys.
  "audio-meta": Schema.encodeSync(AudioMeta)({
    capture_start: {
      at: "2026-12-08T09:15:00.25-03:00",
      kind: "instant",
      time_zone: "America/Sao_Paulo",
    },
    clock_synced: true,
    content_sha256: "0".repeat(64),
    device_ref: "20261208_091630_00007",
    duration_ms: 89_750,
    session: {
      id: "00000000-0000-7000-8000-0000000000d0",
      started_at: "2026-12-08T09:14:58.5-03:00",
    },
    stream: "focused_a",
  }),
  "audio-uploaded": Schema.encodeSync(AudioUploaded)({
    chunk_id: "00000000-0000-7000-8000-0000000000c0",
    duplicate: false,
  }),
  // Request body for `POST /v1/transcripts`. Chunk fields match `audio-meta`.
  "transcripts-request": Schema.encodeSync(TranscriptsPayload)({
    capture_start: {
      at: "2026-12-08T09:15:00.25-03:00",
      kind: "instant",
      time_zone: "America/Sao_Paulo",
    },
    clock_synced: true,
    device_ref: "20261208_091630_00007",
    duration_ms: 8_400,
    stream: "focused_a",
    transcriber: { model: "example-model-v1", provider: "example-stt" },
    turns: [
      {
        confidence: 0.92,
        end_ms: 2_900,
        kind: "speech",
        language: "en",
        speaker_confidence: 0.7,
        speaker_label: "A",
        speaker_name: "Example",
        start_ms: 0,
        text: "Example line one.",
        words: [
          { confidence: 0.95, end_ms: 600, start_ms: 0, text: "Example" },
          { confidence: 0.9, end_ms: 1_100, start_ms: 650, text: "line" },
        ],
      },
      { end_ms: 6_000, kind: "media", start_ms: 3_100, text: "Example line from a TV." },
    ],
  }),
  // First send of a chunk.
  "transcripts-accepted": Schema.encodeSync(TranscriptsAccepted)({
    appended: 2,
    chunk_id: "tx-0123456789abcdef0123456789abcdef",
    discarded: false,
    duplicate: false,
    turns_count: 2,
  }),
  // Same device, capture start and stream with an identical body: nothing new is written.
  "transcripts-duplicate": Schema.encodeSync(TranscriptsAccepted)({
    appended: 0,
    chunk_id: "tx-0123456789abcdef0123456789abcdef",
    discarded: false,
    duplicate: true,
    turns_count: 2,
  }),
  // Same device, capture start and stream with another body: a 409 problem+json body.
  "transcripts-conflict": Schema.encodeSync(ConflictProblem)(
    new ConflictProblem({
      detail: "This device already sent this capture start and stream with a different body.",
    }),
  ),
});

/**
 * Semver of the `/v1` spec. It is versioned on its own: additive changes
 * bump the minor, fixes the patch. Breaking changes go to `/v2`.
 */
const V1_SPEC_VERSION = "1.1.0";

/**
 * The `/v1` OpenAPI document. Component schemas are sorted by name. The empty
 * top-level `security` and the bare group `tags` are left out: every operation
 * carries its own security, and the tags hold nothing but group names.
 */
export const v1OpenApi = (): Pick<
  OpenApi.OpenAPISpec,
  "openapi" | "info" | "paths" | "components"
> => {
  const { openapi, info, paths, components } = OpenApi.fromApi(
    HttpApi.make("OzV1").add(DeviceV1Group),
  );
  const schemas = Object.fromEntries(
    Object.entries(components.schemas).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  return {
    openapi,
    info: { ...info, title: "Oz /v1 device API", version: V1_SPEC_VERSION },
    paths,
    components: { ...components, schemas },
  };
};
