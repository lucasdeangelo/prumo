const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Base64 without depending on btoa/Buffer, in chunks so a 10 MB file does not build huge strings at once. */
export function toBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += 3 * 4096) {
    const end = Math.min(start + 3 * 4096, bytes.length);
    let out = "";
    for (let i = start; i < end; i += 3) {
      const a = bytes[i];
      const b = i + 1 < end ? bytes[i + 1] : 0;
      const c = i + 2 < end ? bytes[i + 2] : 0;
      out += ALPHABET[a >> 2] + ALPHABET[((a & 3) << 4) | (b >> 4)] + (i + 1 < end ? ALPHABET[((b & 15) << 2) | (c >> 6)] : "=") + (i + 2 < end ? ALPHABET[c & 63] : "=");
    }
    parts.push(out);
  }
  return parts.join("");
}
