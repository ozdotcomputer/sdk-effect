import { Schema } from "effect";
import * as Multipart from "effect/http/Multipart";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { DeviceBearerAuth } from "./DeviceBearerAuth.ts";
import { V1Problems } from "./problems.ts";

export const LED_MODES = ["doa", "off", "beams"] as const;
export const CAPTURE_WINDOWS = ["fixed", "speech_cut"] as const;

/**
 * When recording began. `instant` is RFC 3339 with an offset or `Z`, with the
 * device's IANA zone when it knows one. `local` is a bare wall time read in
 * `time_zone`. A malformed time never rejects the upload.
 */
export const CaptureStart = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("instant"),
    at: Schema.String,
    time_zone: Schema.optionalKey(Schema.String),
  }),
  Schema.Struct({
    kind: Schema.Literal("local"),
    at: Schema.String,
    time_zone: Schema.String,
  }),
]).annotate({
  description: "Capture start as an absolute instant, or a local wall time plus an IANA zone",
  identifier: "CaptureStart",
});

/**
 * A client capture session that lines up one device's streams (for example
 * `mic` and `system` from Desktop). `started_at` is RFC 3339 with an offset or `Z`.
 */
export const AudioSession = Schema.Struct({
  id: Schema.String.check(Schema.isNonEmpty(), Schema.isMaxLength(128)),
  started_at: Schema.String.check(
    Schema.isPattern(
      /^\d{4}-\d{2}-\d{2}[Tt]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})$/u,
      {
        expected: "an RFC 3339 instant with an offset or Z",
      },
    ),
    Schema.makeFilter((at: string) => Number.isFinite(Date.parse(at)), {
      expected: "a real date and time",
    }),
  ),
}).annotate({
  description: "Client capture session shared by a device's streams",
  identifier: "AudioSession",
});

/** `meta` part of `POST /v1/audio`. The runtime mints the chunk id. */
export const AudioMeta = Schema.Struct({
  // Lowercase hex SHA-256 of the `audio` part.
  content_sha256: Schema.String,
  capture_start: CaptureStart,
  // Not range-checked: time fields never reject an upload.
  duration_ms: Schema.Finite,
  // False when the device clock was not synced when capture began.
  clock_synced: Schema.Boolean,
  // Derived stream label. The same capture start with other bytes is a separate chunk.
  stream: Schema.optionalKey(Schema.String),
  // The device's own file name, for support only. Never a key.
  device_ref: Schema.optionalKey(Schema.String),
  // The capture session this chunk belongs to. A session another device holds is a 409.
  session: Schema.optionalKey(AudioSession),
}).annotate({
  description: "Audio chunk metadata",
  identifier: "AudioMeta",
});

/**
 * Cap for one chunk body: about 437 s of 16 kHz mono 16-bit WAV. Keeps a
 * chunk under a 20 MB inline limit once base64 grows it.
 */
export const AUDIO_MAX_BYTES = 14_000_000;

const AudioUploadPayload = Schema.Struct({
  audio: Multipart.SingleFileSchema,
  meta: Schema.fromJsonString(AudioMeta),
  // Refused while streaming, so an oversized upload is never written to disk in full.
}).pipe(HttpApiSchema.asMultipart({ maxFileSize: AUDIO_MAX_BYTES, maxParts: 2 }));

export const AudioUploaded = Schema.Struct({
  chunk_id: Schema.String,
  // True when this upload repeats one the runtime already has.
  duplicate: Schema.Boolean,
}).annotate({
  description: "Audio chunk stored; STT scheduled asynchronously",
  identifier: "AudioUploaded",
});

/** Largest signed 32-bit integer: the cap on offsets and durations. */
const INT4_MAX = 2_147_483_647;

/** Whole milliseconds, 0 or more. */
const OffsetMs = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: INT4_MAX }));

/** 0 to 1. The runtime stores turn confidence as 0 to 100. */
const UnitConfidence = Schema.Finite.check(Schema.isBetween({ minimum: 0, maximum: 1 }));

/** `end_ms` must not be before `start_ms`. */
const endNotBeforeStart = Schema.makeFilter<{
  readonly end_ms: number;
  readonly start_ms: number;
}>(
  (span) =>
    span.end_ms >= span.start_ms || { issue: "end_ms is before start_ms", path: ["end_ms"] },
  { expected: "end_ms greater than or equal to start_ms" },
);

/** Short free-text label; the cap only guards storage. */
const Label = Schema.String.check(Schema.isMaxLength(200));

/** One word inside a turn, timed like the turn. */
export const TranscriptWord = Schema.Struct({
  text: Label.annotate({ description: "The word as transcribed" }),
  start_ms: OffsetMs.annotate({ description: "Start, in ms from the chunk's capture_start" }),
  end_ms: OffsetMs.annotate({
    description: "End, in ms from the chunk's capture_start. Not before start_ms",
  }),
  confidence: Schema.optionalKey(
    UnitConfidence.annotate({ description: "Transcription confidence for the word, 0 to 1" }),
  ),
})
  .annotate({ description: "One word, with offsets in ms from the chunk's capture_start" })
  .check(endNotBeforeStart)
  .annotate({ identifier: "TranscriptWord" });

/**
 * What a turn is. `speech` (the default) is a person talking in the room,
 * `media` is a TV, radio or podcast (stored, marked as heard through media),
 * `noise` is not speech and is dropped.
 */
export const TRANSCRIPT_TURN_KINDS = ["speech", "media", "noise"] as const;

/** One turn of `POST /v1/transcripts`. Offsets are ms from the chunk's `capture_start`. */
export const TranscriptTurn = Schema.Struct({
  text: Schema.String.check(
    Schema.isMaxLength(10_000),
    Schema.isPattern(/\S/u, { expected: "text with a non-space character" }),
  ).annotate({
    description: "What was said. Trimmed by the runtime; must not be blank. At most 10,000 chars",
  }),
  start_ms: OffsetMs.annotate({ description: "Start, in ms from the chunk's capture_start" }),
  end_ms: OffsetMs.annotate({
    description: "End, in ms from the chunk's capture_start. Not before start_ms",
  }),
  confidence: Schema.optionalKey(
    UnitConfidence.annotate({ description: "Transcription confidence for the turn, 0 to 1" }),
  ),
  language: Schema.optionalKey(
    Schema.String.check(
      // Private-use (x-...) and grandfathered (i-...) tags are valid BCP 47 too.
      Schema.isPattern(/^(?:[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*|[xXiI](?:-[A-Za-z0-9]{1,8})+)$/u, {
        expected: "a BCP 47 language tag",
      }),
    ).annotate({ description: 'BCP 47 language tag, such as "en" or "pt-BR"' }),
  ),
  words: Schema.optionalKey(
    Schema.Array(TranscriptWord)
      .check(Schema.isMaxLength(10_000))
      .annotate({ description: "Word timings, kept as evidence" }),
  ),
  kind: Schema.optionalKey(
    Schema.Literals(TRANSCRIPT_TURN_KINDS).annotate({
      description:
        "speech (default): a person talking. media: a TV, radio or podcast; stored and marked as heard through media. noise: not speech; dropped",
    }),
  ),
  speaker_label: Schema.optionalKey(
    Label.annotate({
      description:
        'Chunk-scoped voice label such as "A" or "spk_1". Only says whether two turns in this chunk are the same voice. Never stored as a name',
    }),
  ),
  speaker_name: Schema.optionalKey(
    Label.annotate({
      description:
        "Who the sender thinks spoke. A hint matched against the roster; with no match the turn stays uncertain and keeps the hint as evidence. The runtime decides identity",
    }),
  ),
  speaker_confidence: Schema.optionalKey(
    UnitConfidence.annotate({ description: "Sender's confidence in speaker_name, 0 to 1" }),
  ),
})
  .annotate({
    description:
      "One transcribed turn. start_ms and end_ms are required; the runtime never guesses timing",
  })
  .check(endNotBeforeStart)
  .annotate({ identifier: "TranscriptTurn" });

/** The transcription engine, kept for debugging and cost only. Never used for logic. */
export const Transcriber = Schema.Struct({
  provider: Label.check(Schema.isNonEmpty()).annotate({
    description: 'Transcription vendor or engine, such as "whisper.cpp"',
  }),
  model: Schema.optionalKey(Label.annotate({ description: "Model name or version" })),
}).annotate({
  description:
    "Engine that produced the turns. Stored for debugging and cost; never used for logic",
  identifier: "Transcriber",
});

/**
 * `POST /v1/transcripts` body: one chunk of turns transcribed by the sender.
 * Chunk fields match the `meta` part of `/v1/audio`. A chunk is either a
 * transcript or audio, never both.
 */
export const TranscriptsPayload = Schema.Struct({
  // Same union as /v1/audio. Reused unannotated so the spec keeps one CaptureStart.
  capture_start: CaptureStart,
  duration_ms: Schema.Int.check(Schema.isBetween({ minimum: 1, maximum: INT4_MAX })).annotate({
    description: "Length of the recording the turns came from, in ms",
  }),
  clock_synced: Schema.Boolean.annotate({
    description: "False when the device clock was not synced when capture began",
  }),
  stream: Schema.optionalKey(
    Schema.String.annotate({
      description:
        "Derived stream label, as on /v1/audio. Missing or empty means the primary stream",
    }),
  ),
  device_ref: Schema.optionalKey(
    Schema.String.annotate({ description: "The device's own name for the chunk. Support only" }),
  ),
  turns: Schema.Array(TranscriptTurn)
    .check(Schema.isMinLength(1), Schema.isMaxLength(500))
    .annotate({ description: "1 to 500 turns" }),
  transcriber: Schema.optionalKey(Transcriber),
}).annotate({
  description:
    "One chunk of turns transcribed by the sender. Each turn is placed at the capture_start instant + start_ms, and the chunk is filed under the runtime's local day. A capture_start the runtime cannot read, or one before 2000 or more than a day ahead, is a 400: the runtime never guesses timing. A repeat is the same device, capture_start instant and stream: with an identical body it is a duplicate, with any other body a 409. Unknown fields are ignored",
  identifier: "TranscriptsPayload",
});

export const TranscriptsAccepted = Schema.Struct({
  chunk_id: Schema.String.annotate({
    description: "Runtime chunk id. The same for every repeat of this chunk",
  }),
  duplicate: Schema.Boolean.annotate({
    description: "True when this chunk was already stored with this body; nothing new was written",
  }),
  appended: Schema.Int.annotate({
    description:
      "Turns this request newly wrote. 0 on a duplicate; on a retry of an interrupted send, only the turns that were missing",
  }),
  discarded: Schema.Boolean.annotate({
    description:
      "True when the chunk had no turn to store (every turn was noise). Nothing is written for it",
  }),
  turns_count: Schema.Int.annotate({
    description: "Turns stored for this chunk. Noise turns are not stored",
  }),
}).annotate({
  description: "Chunk stored, discarded, or found already stored",
  identifier: "TranscriptsAccepted",
});

const AgeS = Schema.optionalKey(Schema.NullOr(Schema.Finite));
const Code = Schema.optionalKey(Schema.NullOr(Schema.String));

/** `PUT /v1/device/heartbeat`. Every field is optional; an omitted one keeps its last value. */
export const HeartbeatPayload = Schema.Struct({
  muted: Schema.optionalKey(Schema.Boolean),
  disk_used_pct: Schema.optionalKey(Schema.Finite),
  disk_free_gb: Schema.optionalKey(Schema.Finite),
  last_chunk_age_s: Schema.optionalKey(Schema.Finite),
  mic_present: Schema.optionalKey(Schema.Boolean),
  // Clock fields are Unknown on purpose: the runtime drops a bad value instead
  // of rejecting the whole heartbeat.
  clock_synced: Schema.optionalKey(Schema.Unknown),
  clock_offset_ms: Schema.optionalKey(Schema.Unknown),
  clock_sync_age_s: Schema.optionalKey(Schema.Unknown),
  tz: Schema.optionalKey(Schema.Unknown),
  running: Schema.optionalKey(
    Schema.Struct({
      reported_at: Schema.optionalKey(Schema.String),
      files: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
      binaries: Schema.optionalKey(Schema.Record(Schema.String, Schema.String)),
    }),
  ),
  watchdog: Schema.optionalKey(
    Schema.Struct({
      stage: Schema.Finite,
      updated_age_s: Schema.Finite,
      reason: Code,
      last_action: Code,
      last_action_ok: Schema.optionalKey(Schema.NullOr(Schema.Boolean)),
      last_action_reason: Code,
      last_action_age_s: AgeS,
      last_reboot_age_s: AgeS,
      last_recovered_age_s: AgeS,
    }),
  ),
  audio_retention: Schema.optionalKey(
    Schema.Struct({
      keep_hours: Schema.Finite,
      last_deleted_bytes: Schema.Finite,
      last_deleted_chunks: Schema.Finite,
      unsent_chunks: Schema.Finite,
      last_deleted_age_s: AgeS,
      oldest_unsent_age_s: AgeS,
    }),
  ),
}).annotate({
  description: "Device status",
  identifier: "HeartbeatPayload",
});

export const HeartbeatAccepted = Schema.Struct({
  device_id: Schema.String,
  hostname: Schema.String,
  last_seen_at: Schema.String,
}).annotate({
  description: "Device presence updated from heartbeat",
  identifier: "HeartbeatAccepted",
});

const ProfileMember = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  nickname: Schema.NullOr(Schema.String),
  pronouns: Schema.NullOr(Schema.String),
  role: Schema.String,
});

const ProfileVisitor = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  relationship: Schema.NullOr(Schema.String),
});

const ProfileOutsider = Schema.Struct({
  id: Schema.String,
  name: Schema.String,
  aliases: Schema.Array(Schema.String),
  ties: Schema.Array(Schema.String),
});

/** `GET /v1/device/config`: this device's mic settings plus the group profile. */
export const DeviceConfig = Schema.Struct({
  device_id: Schema.String,
  hostname: Schema.String,
  led_mode: Schema.Literals(LED_MODES),
  capture_window: Schema.Literals(CAPTURE_WINDOWS),
  min_window_sec: Schema.Int,
  max_window_sec: Schema.Int,
  chunk_seconds: Schema.Int,
  // Changes with the mic settings. Never empty.
  version: Schema.NonEmptyString,
  profile: Schema.Struct({
    name: Schema.String,
    time_zone: Schema.String,
    members: Schema.Array(ProfileMember),
    member_relations: Schema.Array(Schema.String),
    visitors: Schema.Array(ProfileVisitor),
    outsiders: Schema.Array(ProfileOutsider),
    mixup_pairs: Schema.Array(Schema.Struct({ a: Schema.String, b: Schema.String })),
  }),
}).annotate({
  description: "Device settings and group profile",
  identifier: "DeviceConfig",
});

/**
 * Device group on `/v1`. Bearer device token, snake_case bodies, no runtime
 * id on the wire, problem+json errors.
 */
export const DeviceV1Group = HttpApiGroup.make("DeviceV1")
  .add(
    HttpApiEndpoint.post("audio", "/v1/audio", {
      payload: AudioUploadPayload,
      success: AudioUploaded,
    }),
  )
  .add(
    HttpApiEndpoint.post("transcripts", "/v1/transcripts", {
      payload: TranscriptsPayload,
      success: TranscriptsAccepted,
    }),
  )
  .add(
    HttpApiEndpoint.put("heartbeat", "/v1/device/heartbeat", {
      payload: HeartbeatPayload,
      success: HeartbeatAccepted,
    }),
  )
  .add(
    HttpApiEndpoint.get("config", "/v1/device/config", {
      success: DeviceConfig,
    }),
  )
  .middleware(DeviceBearerAuth)
  .middleware(V1Problems);
