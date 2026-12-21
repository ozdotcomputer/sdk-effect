import { HttpApiMiddleware, HttpApiSecurity } from "effect/http-api";
import type { DevicePrincipal } from "./DevicePrincipal.ts";
import { ForbiddenProblem, UnauthorizedProblem } from "./problems.ts";

/**
 * `/v1` device auth. The device token rides as `Authorization: Bearer`; the
 * runtime comes from the request, never from the wire. Errors are problems,
 * so the `/v1` group documents problem+json only. The runtime provides the
 * live layer.
 */
export class DeviceBearerAuth extends HttpApiMiddleware.Service<
  DeviceBearerAuth,
  {
    readonly provides: DevicePrincipal;
  }
>()("oz/api/effect/DeviceBearerAuth", {
  error: [UnauthorizedProblem, ForbiddenProblem],
  security: {
    bearer: HttpApiSecurity.bearer,
  },
}) {}
