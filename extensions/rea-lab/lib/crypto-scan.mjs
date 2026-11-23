/**
 * REA Lab — FindCrypt-style crypto constant scanner (evidence-first).
 * Static byte scanning matra — target run gardaina, kunai execution chhaina.
 * Provenance: bhetiyo offset = observation; crypto-usage inference = agent ko kaam.
 */
import { readFileSync, existsSync, statSync } from "node:fs";

const SIGNATURES = [
  { id: "aes-sbox", desc: "AES substitution box (first 12 bytes)", bytes: [0x63, 0x7c, 0x77, 0x7b, 0xf2, 0x6f, 0x6b, 0x6f, 0xc5, 0x30, 0x01, 0x67] },
  { id: "aes-inverse-sbox", desc: "AES inverse substitution box", bytes: [0x52, 0x09, 0x7a, 0xd5, 0x30, 0x36, 0xa5, 0x38, 0xbf, 0x40, 0xa3, 0x9e] },
  { id: "sha256-k", desc: "SHA-256 round constants K[0..3]", bytes: [0x42, 0x8a, 0x2f, 0x98, 0x71, 0x37, 0x44, 0x91, 0xb5, 0xc0, 0xfb, 0xcf] },
  { id: "md5-init", desc: "MD5 chaining variables init (LE)", bytes: [0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef, 0xfe, 0xdc, 0xba, 0x98] },
  { id: "sha1-init", desc: "SHA-1 chaining variables init (LE)", bytes: [0xef, 0xcd, 0xab, 0x89, 0x98, 0xba, 0xdc, 0xfe, 0x10, 0x32, 0x54, 0x76] },
  { id: "crc32-table", desc: "CRC-32 (reflected) table entry", bytes: [0x00, 0x00, 0x00, 0x00, 0x96, 0x30, 0x07, 0x77, 0x2c, 0x61, 0x0e, 0xee] },
  { id: "base64-alphabet", desc: "Base64 alphabet (std, no padding)", bytes: Buffer.from("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/", "utf8") },
  { id: "tls-client-hello", desc: 'TLS ClientHello prefix "\\x16\\x03\\x01"', bytes: [0x16, 0x03, 0x01] },
];

const MAX_SCAN_BYTES = 512 * 1024 * 1024; // 512 MB bound

function findOccurrences(buf, needle, limit = 50) {
  const hits = [];
  let i = buf.indexOf(needle);
  while (i !== -1 && hits.length < limit) {
    hits.push(i);
    i = buf.indexOf(needle, i + 1);
  }
  return hits;
}

export async function cryptoScan({ path }) {
  if (!path || !existsSync(path)) {
    return { ok: false, error: "FILE_NOT_FOUND", detail: String(path) };
  }
  const size = statSync(path).size;
  if (size > MAX_SCAN_BYTES) {
    return { ok: false, error: "FILE_TOO_LARGE", detail: `${size} > ${MAX_SCAN_BYTES} (bounded scan)` };
  }
  const buf = readFileSync(path);
  const findings = [];
  for (const sig of SIGNATURES) {
    const needle = Buffer.from(sig.bytes);
    const hits = findOccurrences(buf, needle);
    if (hits.length) {
      findings.push({
        signature: sig.id,
        description: sig.desc,
        occurrences: hits.length,
        offsets: hits.slice(0, 10).map((h) => "0x" + h.toString(16)),
        provenance: "observation (exact byte match)",
      });
    }
  }
  return {
    ok: true,
    path,
    fileSize: size,
    scannedSignatures: SIGNATURES.length,
    found: findings.length,
    findings,
    interpretation: findings.length
      ? "Crypto constants bhetiye — crypto implementation/embedded assets ko strong signal (observation; usage agent le decompile garera confirm garchha)."
      : "Kunai known crypto constant bheti-enay (bounded scan, observation).",
    limitations: [
      "Signature bina ko custom crypto dekhdaina",
      "Compressed sections (APK classes.dex) bhitrako constants APK-file-level scan ma nadekhine sakchha — extraction pachi scan garnu hos",
    ],
  };
}
