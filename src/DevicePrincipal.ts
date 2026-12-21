import { Context, Layer } from "effect";

/**
 * The device a `/v1` request authenticated as. The runtime that serves the
 * request owns the device, so the principal carries no runtime id.
 */
export class DevicePrincipal extends Context.Service<
  DevicePrincipal,
  {
    readonly deviceId: string;
    readonly hostname: string;
  }
>()("oz/api/effect/DevicePrincipal") {
  static readonly layer = (principal: DevicePrincipal["Service"]): Layer.Layer<DevicePrincipal> =>
    Layer.succeed(DevicePrincipal, DevicePrincipal.of(principal));
}
