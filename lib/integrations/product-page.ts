import "server-only";

import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

import { parseProductPage, type ProductPreview } from "@/lib/domain/purchases";

// Fetches a product page a person pasted. The server runs inside the home network (TrueNAS,
// Tailscale), so every address the name resolves to is checked at connect time: no loopback,
// private, link-local, CGNAT/Tailscale or other reserved range is ever reached, also not through
// a redirect or a DNS answer that changes between checks.

const blocked = new BlockList();
for (const [net, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12],
  ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) blocked.addSubnet(net, prefix, "ipv4");
for (const [net, prefix] of [
  ["::", 128], ["::1", 128], ["64:ff9b::", 96], ["100::", 64], ["2001::", 23], ["2001:db8::", 32],
  ["fc00::", 7], ["fe80::", 10], ["fec0::", 10], ["ff00::", 8],
] as const) blocked.addSubnet(net, prefix, "ipv6");

export function isPublicAddress(address: string): boolean {
  // IPv4-mapped IPv6 (::ffff:127.0.0.1) is checked as the IPv4 address it carries.
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(address);
  if (mapped) return isPublicAddress(mapped[1]);
  if (/^::ffff:/i.test(address)) return false;
  const family = isIP(address);
  if (family === 0) return false;
  return !blocked.check(address, family === 4 ? "ipv4" : "ipv6");
}

class BlockedAddress extends Error {}

const safeLookup: LookupFunction = (hostname, options, callback) => {
  lookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error, "", 0);
    const list = addresses as Array<{ address: string; family: number }>;
    if (list.length === 0 || list.some((a) => !isPublicAddress(a.address))) {
      return callback(new BlockedAddress("Endereço não permitido"), "", 0);
    }
    if ((options as { all?: boolean }).all) return (callback as unknown as (e: null, a: typeof list) => void)(null, list);
    callback(null, list[0].address, list[0].family);
  });
};

const MAX_BYTES = 1_500_000;
const TIMEOUT_MS = 8_000;
const MAX_REDIRECTS = 4;

function allowedUrl(url: URL): boolean {
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "80" && url.port !== "443") return false;
  // An IP literal skips DNS, so it is checked here.
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host)) return isPublicAddress(host);
  return host.includes(".") && !/\.(local|localhost|internal|lan|home|ts\.net)$/i.test(host);
}

function getOnce(url: URL): Promise<{ status: number; location?: string; body?: string; type?: string }> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const request = client.request(
      url,
      {
        method: "GET",
        lookup: safeLookup,
        timeout: TIMEOUT_MS,
        headers: {
          // A browser-like request: many stores return an empty shell to unknown clients.
          "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
          accept: "text/html,application/xhtml+xml",
          "accept-language": "pt-BR,pt;q=0.9",
        },
      },
      (response) => {
        const status = response.statusCode ?? 0;
        if (status >= 300 && status < 400 && response.headers.location) {
          response.resume();
          return resolve({ status, location: response.headers.location });
        }
        const type = String(response.headers["content-type"] ?? "");
        if (!/text\/html|application\/xhtml/i.test(type)) {
          response.destroy();
          return resolve({ status, type });
        }
        let size = 0;
        const chunks: Buffer[] = [];
        response.on("data", (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_BYTES) {
            // The metadata lives in <head>: what arrived so far is enough.
            response.destroy();
            return resolve({ status, type, body: Buffer.concat(chunks).toString("utf8") });
          }
          chunks.push(chunk);
        });
        response.on("end", () => resolve({ status, type, body: Buffer.concat(chunks).toString("utf8") }));
        response.on("error", reject);
      },
    );
    request.on("timeout", () => request.destroy(new Error("Tempo esgotado")));
    request.on("error", reject);
    request.end();
  });
}

export type FetchResult = { ok: true; preview: ProductPreview; finalUrl: string } | { ok: false; reason: "blocked" | "unreachable" | "not_html" };

/** Reads a product page and returns what it says about the product. Never throws. */
export async function fetchProductPreview(rawUrl: string): Promise<FetchResult> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "blocked" };
  }
  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      if (!allowedUrl(url)) return { ok: false, reason: "blocked" };
      const result = await getOnce(url);
      if (result.location) {
        url = new URL(result.location, url);
        continue;
      }
      if (result.body === undefined) return { ok: false, reason: "not_html" };
      if (result.status >= 400) return { ok: false, reason: "unreachable" };
      return { ok: true, preview: parseProductPage(result.body, url.toString()), finalUrl: url.toString() };
    }
    return { ok: false, reason: "unreachable" };
  } catch (error) {
    return { ok: false, reason: error instanceof BlockedAddress ? "blocked" : "unreachable" };
  }
}
