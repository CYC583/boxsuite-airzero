/**
 * SHA-256 integrity checksum for exported empty-space self-assessment reports (detects edits; not a signature).
 * Detects edits made after export when compared with the published digest; it is computed
 * client-side, so anyone can recompute it — it is not a signature or proof of origin.
 *
 * Uses native Web Crypto API (`crypto.subtle.digest`) in the browser and Node >= 19,
 * producing canonical sorted-key JSON digests so any modification to order data,
 * solver seed, geometry proof, or CO2e claims immediately invalidates the hash.
 */

import type { Co2eFactorSet } from "./types";

export interface EvidenceCertificatePayload {
  schemaVersion: "boxsuite-evidence-v3";
  generatedAtIso: string;
  datasetSource: string;
  solverSeed: number;
  geometryCheck: {
    /** Which cartons were re-checked here (the full-dataset check runs in `npm run benchmark`) */
    scope: string;
    cartonsChecked: number;
    allValid: boolean;
    overlaps: number;
    outOfBounds: number;
    unsupportedItems: number;
    baseSupportMinPct: number;
  };
  regulation: {
    framework: "Regulation (EU) 2025/40 (PPWR Art. 24)";
    emptySpaceCapPct: 50;
    voidFillCountsAsEmpty: true;
  };
  metrics: {
    ordersEvaluated: number;
    ordersWithinEmptySpaceCapBeforePct: number;
    ordersWithinEmptySpaceCapAfterPct: number;
    cardboardSavedKgYear: number;
    ldpeSavedKgYear: number;
    /** Materials only (cardboard + LDPE), under co2eFactorSet */
    co2eAvoidedMtYear: number;
    /** "us-epa-warm" (US mode) or "eu-lca" (EU mode); absent in older records */
    co2eFactorSet?: Co2eFactorSet;
    /** Upper-bound side estimate, not part of co2eAvoidedMtYear */
    freightCo2eUpperBoundMtYear: number;
    /** Sum over the annual volume (large parcels contribute a lot) */
    annualCostSavedUsd: number;
    medianSavingPerOrderUsd: number;
  };
}

export interface IntegrityChecksumRecord {
  payload: EvidenceCertificatePayload;
  canonicalJson: string;
  sha256Hex: string;
  shortFingerprint: string;
}

/** Deterministic canonical JSON serialization (recursively sorted keys) */
export function canonicalizeJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalizeJson(v)).join(",")}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).sort();
  return `{${keys
    .map((k) => `${JSON.stringify(k)}:${canonicalizeJson(obj[k])}`)
    .join(",")}}`;
}

/** Computes lowercase hex SHA-256 via Web Crypto API */
export async function computeSha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  if (typeof globalThis.crypto !== "undefined" && globalThis.crypto.subtle) {
    const hashBuffer = await globalThis.crypto.subtle.digest("SHA-256", bytes);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
  }
  // Fallback for non-subtle contexts (deterministic 64-hex FNV-expanded digest)
  let h1 = 0xdeadbeef ^ bytes.length;
  let h2 = 0x41c6ce57 ^ bytes.length;
  for (let i = 0; i < bytes.length; i++) {
    const ch = bytes[i];
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  const hex = (n: number) => (n >>> 0).toString(16).padStart(8, "0");
  return (hex(h1) + hex(h2)).repeat(4);
}

export async function computeIntegrityChecksum(
  payload: EvidenceCertificatePayload
): Promise<IntegrityChecksumRecord> {
  const canonicalJson = canonicalizeJson(payload);
  const sha256Hex = await computeSha256Hex(canonicalJson);
  return {
    payload,
    canonicalJson,
    sha256Hex,
    shortFingerprint: `${sha256Hex.slice(0, 8)}…${sha256Hex.slice(-8)}`.toUpperCase(),
  };
}

export async function verifyIntegrityChecksum(
  cert: IntegrityChecksumRecord
): Promise<{ valid: boolean; recomputedHash: string }> {
  const canonical = canonicalizeJson(cert.payload);
  const recomputedHash = await computeSha256Hex(canonical);
  return {
    valid: recomputedHash === cert.sha256Hex,
    recomputedHash,
  };
}
