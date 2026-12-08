/**
 * `/v1` wire errors: RFC 9457 `application/problem+json`.
 *
 * Each class is one stable `type` URI and one stable `code`; clients branch on
 * either. `title` is fixed per class. `detail` is optional and set only by a
 * handler that chose safe, public text. Mapped errors never copy `message`,
 * which may name internal state.
 *
 * A `/v1` group opts in with `.middleware(V1Problems)` as its last middleware,
 * so it wraps auth too. The runtime layer renders every failure and defect
 * through it.
 */
import { Context, Schema } from "effect";
import { HttpApiError, HttpApiMiddleware } from "effect/http-api";

/** Prefix of every problem `type`. The public docs site serves one page per code. */
export const PROBLEM_TYPE_BASE = "https://oz.computer/problems/";

/** Seconds a client should wait before retrying; sent as `Retry-After` too. */
const RetryAfter = Schema.optionalKey(Schema.Int.check(Schema.isGreaterThanOrEqualTo(0)));

/** Request path segments that failed decoding. Values are never echoed back. */
export const ProblemFieldError = Schema.Struct({
  path: Schema.Array(Schema.Union([Schema.String, Schema.Int])),
});

/** 400: the request failed validation, or a handler rejected its input. */
export class InvalidRequestProblem extends HttpApiError.Problem<InvalidRequestProblem>()(
  "InvalidRequestProblem",
  { status: 400, title: "The request is not valid.", type: `${PROBLEM_TYPE_BASE}invalid_request` },
  {
    code: Schema.tag("invalid_request"),
    errors: Schema.optionalKey(Schema.Array(ProblemFieldError)),
  },
) {}

/** 401: missing or invalid credentials. */
export class UnauthorizedProblem extends HttpApiError.Problem<UnauthorizedProblem>()(
  "UnauthorizedProblem",
  {
    status: 401,
    title: "Credentials are missing or not valid.",
    type: `${PROBLEM_TYPE_BASE}unauthorized`,
  },
  { code: Schema.tag("unauthorized") },
) {}

/** 403: authenticated, but this credential may not do this here. */
export class ForbiddenProblem extends HttpApiError.Problem<ForbiddenProblem>()(
  "ForbiddenProblem",
  {
    status: 403,
    title: "This credential is not allowed to do that.",
    type: `${PROBLEM_TYPE_BASE}forbidden`,
  },
  { code: Schema.tag("forbidden") },
) {}

/** 404: no such resource on this runtime. */
export class NotFoundProblem extends HttpApiError.Problem<NotFoundProblem>()(
  "NotFoundProblem",
  { status: 404, title: "The resource was not found.", type: `${PROBLEM_TYPE_BASE}not_found` },
  { code: Schema.tag("not_found") },
) {}

/** 409: a re-send reused an idempotency key with a different body. */
export class ConflictProblem extends HttpApiError.Problem<ConflictProblem>()(
  "ConflictProblem",
  {
    status: 409,
    title: "The request conflicts with an earlier one.",
    type: `${PROBLEM_TYPE_BASE}conflict`,
  },
  { code: Schema.tag("conflict") },
) {}

/** 413: body or upload over the size limit. */
export class PayloadTooLargeProblem extends HttpApiError.Problem<PayloadTooLargeProblem>()(
  "PayloadTooLargeProblem",
  {
    status: 413,
    title: "The request body is too large.",
    type: `${PROBLEM_TYPE_BASE}payload_too_large`,
  },
  { code: Schema.tag("payload_too_large") },
) {}

/** 415: unsupported request or audio media type. */
export class UnsupportedMediaTypeProblem extends HttpApiError.Problem<UnsupportedMediaTypeProblem>()(
  "UnsupportedMediaTypeProblem",
  {
    status: 415,
    title: "The media type is not supported.",
    type: `${PROBLEM_TYPE_BASE}unsupported_media_type`,
  },
  { code: Schema.tag("unsupported_media_type") },
) {}

/** 426: this client version is past its announced cutoff. */
export class UpgradeRequiredProblem extends HttpApiError.Problem<UpgradeRequiredProblem>()(
  "UpgradeRequiredProblem",
  {
    status: 426,
    title: "This client version is no longer accepted.",
    type: `${PROBLEM_TYPE_BASE}upgrade_required`,
  },
  { code: Schema.tag("upgrade_required"), minimum_version: Schema.optionalKey(Schema.String) },
) {}

/** 429: too many requests; retry after `retry_after` seconds when given. */
export class RateLimitedProblem extends HttpApiError.Problem<RateLimitedProblem>()(
  "RateLimitedProblem",
  { status: 429, title: "Too many requests.", type: `${PROBLEM_TYPE_BASE}rate_limited` },
  { code: Schema.tag("rate_limited"), retry_after: RetryAfter },
) {}

/** 500: unexpected failure. `detail` is typed `never`, so it cannot be set or encoded. */
export class InternalProblem extends HttpApiError.Problem<InternalProblem>()(
  "InternalProblem",
  {
    status: 500,
    title: "The runtime hit an unexpected error.",
    type: `${PROBLEM_TYPE_BASE}internal`,
  },
  { code: Schema.tag("internal"), detail: Schema.optionalKey(Schema.Never) },
) {}

/** 502: an upstream service answered badly. */
export class BadGatewayProblem extends HttpApiError.Problem<BadGatewayProblem>()(
  "BadGatewayProblem",
  { status: 502, title: "An upstream service failed.", type: `${PROBLEM_TYPE_BASE}bad_gateway` },
  { code: Schema.tag("bad_gateway") },
) {}

/** 503: temporarily unavailable; retry after `retry_after` seconds when given. */
export class UnavailableProblem extends HttpApiError.Problem<UnavailableProblem>()(
  "UnavailableProblem",
  {
    status: 503,
    title: "The service is unavailable right now.",
    type: `${PROBLEM_TYPE_BASE}unavailable`,
  },
  { code: Schema.tag("unavailable"), retry_after: RetryAfter },
) {}

/** Every `/v1` problem class, in status order. */
export const V1_PROBLEMS = [
  InvalidRequestProblem,
  UnauthorizedProblem,
  ForbiddenProblem,
  NotFoundProblem,
  ConflictProblem,
  PayloadTooLargeProblem,
  UnsupportedMediaTypeProblem,
  UpgradeRequiredProblem,
  RateLimitedProblem,
  InternalProblem,
  BadGatewayProblem,
  UnavailableProblem,
] as const;

export type V1Problem = InstanceType<(typeof V1_PROBLEMS)[number]>;

export const isV1Problem = (u: unknown): u is V1Problem =>
  V1_PROBLEMS.some((Problem) => u instanceof Problem);

/**
 * Renders a `/v1` group's failures as problems. Declares every class, so the
 * OpenAPI document lists them all as `application/problem+json`.
 * The runtime provides the live layer.
 */
export class V1Problems extends HttpApiMiddleware.Service<V1Problems>()("oz/api/V1Problems", {
  error: V1_PROBLEMS,
}) {}

/**
 * Endpoint annotation marking a `/v1` endpoint deprecated. `V1Problems` then
 * sends `Deprecation` (RFC 9745), `Sunset` (RFC 8594) and a `Link` with
 * `rel="deprecation"` on every response. Pair it with `OpenApi.Deprecated`
 * so the spec marks the endpoint too.
 */
export class Deprecation extends Context.Service<
  Deprecation,
  {
    readonly deprecated_at: Date;
    readonly sunset_at?: Date;
    /** Public page explaining the change and what to use instead. */
    readonly link?: string;
  }
>()("oz/api/Deprecation") {}

/** Response headers for a deprecated endpoint. */
export const deprecationHeaders = (policy: Deprecation["Service"]): Record<string, string> => {
  return {
    deprecation: `@${Math.floor(policy.deprecated_at.getTime() / 1000)}`,
    ...(policy.sunset_at === undefined ? {} : { sunset: policy.sunset_at.toUTCString() }),
    ...(policy.link === undefined ? {} : { link: `<${policy.link}>; rel="deprecation"` }),
  };
};
