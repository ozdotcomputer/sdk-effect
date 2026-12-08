import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { Effect } from "effect";
import { HttpServerRespondable } from "effect/http";
import { HttpApi, HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api";
import {
  Deprecation,
  deprecationHeaders,
  InternalProblem,
  PROBLEM_TYPE_BASE,
  RateLimitedProblem,
  V1_PROBLEMS,
  V1Problems,
} from "./index.ts";

const PROBLEM_JSON = "application/problem+json";

/** Status and code of every catalog entry. Changing one is a breaking wire change. */
const CATALOG: ReadonlyArray<readonly [status: number, code: string]> = [
  [400, "invalid_request"],
  [401, "unauthorized"],
  [403, "forbidden"],
  [404, "not_found"],
  [409, "conflict"],
  [413, "payload_too_large"],
  [415, "unsupported_media_type"],
  [426, "upgrade_required"],
  [429, "rate_limited"],
  [500, "internal"],
  [502, "bad_gateway"],
  [503, "unavailable"],
];

const render = async (
  problem: unknown,
): Promise<{ status: number; body: unknown; type: string }> => {
  if (!HttpServerRespondable.isRespondable(problem)) throw new Error("problem is not respondable");
  const response = await Effect.runPromise(HttpServerRespondable.toResponse(problem));
  const body = response.body;
  assert.equal(body._tag, "Uint8Array");
  if (body._tag !== "Uint8Array") throw new Error("unexpected body");
  return {
    body: JSON.parse(new TextDecoder().decode(body.body)),
    status: response.status,
    type: body.contentType,
  };
};

describe("v1 problems", () => {
  it("keeps the catalog stable", () => {
    assert.equal(V1_PROBLEMS.length, CATALOG.length);
  });

  for (const [index, [status, code]] of CATALOG.entries()) {
    it(`renders ${code} as ${status} application/problem+json`, async () => {
      const Problem = V1_PROBLEMS[index];
      assert.ok(Problem);
      const { body, status: got, type } = await render(new Problem());
      assert.equal(got, status);
      assert.equal(type, PROBLEM_JSON);
      const { title, ...rest } = body as { title: unknown };
      assert.equal(typeof title, "string");
      assert.deepEqual(rest, { code, status, type: `${PROBLEM_TYPE_BASE}${code}` });
    });
  }

  it("sends retry_after when set", async () => {
    const { body } = await render(new RateLimitedProblem({ retry_after: 30 }));
    assert.equal((body as { retry_after: number }).retry_after, 30);
  });

  it("never carries detail on internal", async () => {
    const { body } = await render(new InternalProblem());
    assert.equal(Object.hasOwn(body as object, "detail"), false);
  });

  it("documents every error of a /v1 group as problem+json", () => {
    const group = HttpApiGroup.make("Example")
      .add(HttpApiEndpoint.get("example", "/v1/example"))
      .middleware(V1Problems);
    const spec = OpenApi.fromApi(HttpApi.make("Example").add(group));
    const responses = spec.paths["/v1/example"]?.get?.responses ?? {};
    for (const [status] of CATALOG) {
      const response = Object.entries(responses).find(([key]) => key === String(status))?.[1];
      assert.ok(response, `missing ${status}`);
      const types = Object.keys(("content" in response ? response.content : undefined) ?? {});
      assert.deepEqual(types, [PROBLEM_JSON], `${status}`);
    }
  });
});

describe("deprecationHeaders", () => {
  it("sends Deprecation, Sunset and Link", () => {
    const policy = Deprecation.of({
      deprecated_at: new Date("2027-01-01T00:00:00Z"),
      link: "https://oz.computer/changes/example",
      sunset_at: new Date("2027-07-01T00:00:00Z"),
    });
    assert.deepEqual(deprecationHeaders(policy), {
      deprecation: "@1798761600",
      link: '<https://oz.computer/changes/example>; rel="deprecation"',
      sunset: "Thu, 01 Jul 2027 00:00:00 GMT",
    });
  });

  it("sends only Deprecation when nothing else is set", () => {
    assert.deepEqual(deprecationHeaders({ deprecated_at: new Date(0) }), { deprecation: "@0" });
  });
});
