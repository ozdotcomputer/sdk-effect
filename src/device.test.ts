import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Schema } from "effect";
import { v1ContractFixtures, v1OpenApi } from "./contract.ts";
import {
  AudioMeta,
  AudioSession,
  AudioUploaded,
  ConflictProblem,
  TranscriptsAccepted,
  TranscriptsPayload,
} from "./index.ts";

describe("/v1 device contract", () => {
  it("documents exactly the four /v1 device endpoints", () => {
    const spec = v1OpenApi();
    assert.deepEqual(Object.keys(spec.paths).sort(), [
      "/v1/audio",
      "/v1/device/config",
      "/v1/device/heartbeat",
      "/v1/transcripts",
    ]);
  });

  it("authenticates every endpoint with a bearer token only", () => {
    const spec = v1OpenApi();
    assert.deepEqual(Object.keys(spec.components.securitySchemes), ["bearer"]);
    const methods = ["get", "put", "post", "patch", "delete"] as const;
    const operations = Object.values(spec.paths).flatMap((item) =>
      methods.flatMap((method) => (item[method] === undefined ? [] : [item[method]])),
    );
    assert.equal(operations.length, 4);
    for (const op of operations) {
      assert.deepEqual(op.security, [{ bearer: [] }]);
    }
  });

  it("decodes every fixture through its schema", () => {
    const fixtures = v1ContractFixtures();
    const schemas: Record<string, Schema.Codec<unknown, unknown>> = {
      "audio-meta": AudioMeta,
      "audio-uploaded": AudioUploaded,
      "transcripts-accepted": TranscriptsAccepted,
      "transcripts-conflict": ConflictProblem,
      "transcripts-duplicate": TranscriptsAccepted,
      "transcripts-request": TranscriptsPayload,
    };
    assert.deepEqual(Object.keys(fixtures).sort(), Object.keys(schemas).sort());
    for (const [name, schema] of Object.entries(schemas)) {
      assert.doesNotThrow(() => Schema.decodeUnknownSync(schema)(fixtures[name]), name);
    }
  });

  it("checks the audio meta session", () => {
    const decode = Schema.decodeUnknownSync(AudioSession);
    const startedAt = "2026-12-08T12:14:58Z";
    assert.doesNotThrow(() => decode({ id: "s1", started_at: startedAt }));
    assert.doesNotThrow(() => decode({ id: "s1", started_at: "2026-12-08T09:14:58.5-03:00" }));
    assert.throws(() => decode({ id: "", started_at: startedAt }));
    assert.throws(() => decode({ id: "x".repeat(129), started_at: startedAt }));
    assert.throws(() => decode({ id: "s1", started_at: "2026-12-08T09:14:58" }));
    assert.throws(() => decode({ id: "s1", started_at: "2026-13-40T09:14:58Z" }));
  });
});
