import { http, type HttpTransport, type HttpTransportConfig } from "viem";

/** viem's http(), waiting out "over rate limit" refusals: X Layer's public RPCs answer them with HTTP 200 and a JSON-RPC
 *  code viem never retries, at about 13 requests a second. */
export const rpcHttp = (url: string, config?: HttpTransportConfig): HttpTransport => {
  const make = http(url, config);
  return ((options) => {
    const t = make(options);
    const request = async (args: never) => {
      for (let i = 0; ; i++) {
        try {
          return await t.request(args);
        } catch (e) {
          if (i > 5 || !/rate limit/i.test(String((e as { details?: string }).details ?? e))) throw e;
          await new Promise((r) => setTimeout(r, 200 * 2 ** i * (0.5 + Math.random())));
        }
      }
    };
    return { ...t, request };
  }) as HttpTransport;
};
