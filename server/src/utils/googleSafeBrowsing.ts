// ============================================================
// googleSafeBrowsing.ts — Google Safe Browsing API v5 Integration
// ============================================================
// This file extracts URLs from a message and queries Google's
// official Safe Browsing API v5 (urls.search endpoint) to check
// if any URL is listed as known malware or phishing.
//
// ⚠️ Important Protocol Note:
// Google Safe Browsing API v5 returns binary Protocol Buffers
// (Content-Type: application/x-protobuf). It does NOT support JSON
// (requesting alt=json returns HTTP 400 Unsupported Output Format).
// Therefore, we decode the binary protobuf payload directly using
// Google's official SearchUrlsResponse schema without heavy external libraries.
// ============================================================

import { env } from "../config/env.js"; // validated environment variables

// ---- Result structure for a single URL check ----
export interface UrlCheckResult {
  url: string;
  isThreat: boolean | null; // true = unsafe, false = clean, null = unchecked / unverified
  threatDetails?: string;
}

// ---- Complete Google check response structure ----
export interface GoogleSafeBrowsingReport {
  status: "NOT_CONFIGURED" | "NOT_APPLICABLE" | "CHECK_COMPLETED" | "UNAVAILABLE";
  hasUnsafeUrl: boolean;
  urlsChecked: UrlCheckResult[];
  message: string;
}

// ============================================================
// Protocol Buffer Schema Definitions & Decoder for Safe Browsing v5
// ============================================================
// Schema:
//   message SearchUrlsResponse {
//     repeated ThreatUrl threats = 1;
//     google.protobuf.Duration cache_duration = 2;
//   }
//   message ThreatUrl {
//     string url = 1;
//     repeated ThreatType threat_types = 2;
//   }
//   enum ThreatType {
//     THREAT_TYPE_UNSPECIFIED = 0;
//     MALWARE = 1;
//     SOCIAL_ENGINEERING = 2;
//     UNWANTED_SOFTWARE = 3;
//     POTENTIALLY_HARMFUL_APPLICATION = 4;
//   }
// ============================================================

// Map enum integers to human-readable threat names
const THREAT_TYPE_NAMES: Record<number, string> = {
  0: "THREAT_TYPE_UNSPECIFIED",
  1: "MALWARE",
  2: "SOCIAL_ENGINEERING",
  3: "UNWANTED_SOFTWARE",
  4: "POTENTIALLY_HARMFUL_APPLICATION",
};

interface DecodedThreatUrl {
  url: string;
  threatTypes: string[];
}

interface DecodedSearchUrlsResponse {
  threats: DecodedThreatUrl[];
}

// Helper: Read a variable-length integer (Varint) from a Buffer
function readVarint(buf: Buffer, startPos: number): { val: number; nextPos: number } {
  let val = 0;
  let shift = 0;
  let pos = startPos;

  while (pos < buf.length) {
    const byte = buf[pos++];
    val |= (byte & 0x7f) << shift;
    if ((byte & 0x80) === 0) break;
    shift += 7;
  }

  return { val, nextPos: pos };
}

// Helper: Decode a single ThreatUrl message (Field 1 of SearchUrlsResponse)
function decodeThreatUrl(buf: Buffer): DecodedThreatUrl {
  let pos = 0;
  let url = "";
  const threatTypes: string[] = [];

  while (pos < buf.length) {
    const key = buf[pos++];
    const fieldNum = key >> 3;
    const wireType = key & 7;

    if (fieldNum === 1 && wireType === 2) {
      // Field 1 (string url): Length-delimited string
      const { val: len, nextPos } = readVarint(buf, pos);
      pos = nextPos;
      url = buf.subarray(pos, pos + len).toString("utf8");
      pos += len;
    } else if (fieldNum === 2) {
      // Field 2 (repeated ThreatType): Can be unpacked varint or packed repeated (wireType 2)
      if (wireType === 0) {
        const { val: enumVal, nextPos } = readVarint(buf, pos);
        pos = nextPos;
        threatTypes.push(THREAT_TYPE_NAMES[enumVal] || "MALWARE");
      } else if (wireType === 2) {
        const { val: packLen, nextPos } = readVarint(buf, pos);
        pos = nextPos;
        const end = pos + packLen;
        while (pos < end) {
          const { val: enumVal, nextPos: np } = readVarint(buf, pos);
          pos = np;
          threatTypes.push(THREAT_TYPE_NAMES[enumVal] || "MALWARE");
        }
      }
    } else {
      // Skip unsupported or unknown wire fields safely
      if (wireType === 0) {
        const { nextPos } = readVarint(buf, pos);
        pos = nextPos;
      } else if (wireType === 2) {
        const { val: len, nextPos } = readVarint(buf, pos);
        pos = nextPos + len;
      } else if (wireType === 1) {
        pos += 8;
      } else if (wireType === 5) {
        pos += 4;
      } else {
        break;
      }
    }
  }

  return { url, threatTypes };
}

// Helper: Decode the root SearchUrlsResponse protobuf
export function decodeSearchUrlsResponse(buf: Buffer): DecodedSearchUrlsResponse {
  let pos = 0;
  const threats: DecodedThreatUrl[] = [];

  while (pos < buf.length) {
    const key = buf[pos++];
    const fieldNum = key >> 3;
    const wireType = key & 7;

    if (fieldNum === 1 && wireType === 2) {
      // Field 1 (repeated ThreatUrl threats = 1): Length-delimited message
      const { val: len, nextPos } = readVarint(buf, pos);
      pos = nextPos;
      const threatBuf = buf.subarray(pos, pos + len);
      pos += len;
      threats.push(decodeThreatUrl(threatBuf));
    } else {
      // Field 2 (cache_duration) or other metadata: skip safely
      if (wireType === 0) {
        const { nextPos } = readVarint(buf, pos);
        pos = nextPos;
      } else if (wireType === 2) {
        const { val: len, nextPos } = readVarint(buf, pos);
        pos = nextPos + len;
      } else if (wireType === 1) {
        pos += 8;
      } else if (wireType === 5) {
        pos += 4;
      } else {
        break;
      }
    }
  }

  return { threats };
}

// ============================================================
// 1. extractUrls — Pulls URLs out of freeform text
// ============================================================
export const extractUrls = (text: string): string[] => {
  // Simple regex matching URLs starting with http://, https://, or common web links
  const urlPattern = /(https?:\/\/[^\s]+|[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}(?:\/[^\s]*)?)/gi;
  const matches = text.match(urlPattern) || [];

  // Remove duplicates and clean trailing punctuation (like periods or commas)
  const cleanUrls = Array.from(new Set(matches)).map((u) => {
    let clean = u.replace(/[.,!?;]+$/, ""); // remove trailing punctuation
    // If missing http/https protocol, add http:// for the lookup
    if (!/^https?:\/\//i.test(clean)) {
      clean = `http://${clean}`;
    }
    return clean;
  });

  return cleanUrls;
};

// ============================================================
// 2. checkUrlsWithGoogleSafeBrowsing — Calls Google Safe Browsing API v5
// ============================================================
// Endpoint: GET https://safebrowsing.googleapis.com/v5/urls:search?key=KEY&urls=URL
// ============================================================
export const checkUrlsWithGoogleSafeBrowsing = async (
  urls: string[]
): Promise<GoogleSafeBrowsingReport> => {
  // If no URLs exist in the message, Google check is not applicable
  if (!urls || urls.length === 0) {
    return {
      status: "NOT_APPLICABLE",
      hasUnsafeUrl: false,
      urlsChecked: [],
      message: "No URLs found in the message.",
    };
  }

  // Read API key from environment (.env)
  const apiKey = env.GOOGLE_SAFE_BROWSING_API_KEY;

  // If no API key configured, inform user clearly (isThreat is null = unchecked)
  if (!apiKey || apiKey.trim() === "") {
    return {
      status: "NOT_CONFIGURED",
      hasUnsafeUrl: false,
      urlsChecked: urls.map((u) => ({ url: u, isThreat: null })),
      message: "Google Safe Browsing API key is not configured in server/.env.",
    };
  }

  const results: UrlCheckResult[] = [];
  let foundAnyThreat = false;

  for (const url of urls) {
    try {
      // Build the v5 GET request URL
      const apiUrl = `https://safebrowsing.googleapis.com/v5/urls:search?key=${apiKey}&urls=${encodeURIComponent(url)}`;

      const response = await fetch(apiUrl, {
        method: "GET",
      });

      // 1. Diagnose HTTP status errors (e.g. invalid API key, quota exceeded, 400, 403)
      if (!response.ok) {
        console.warn(`⚠️ Google Safe Browsing HTTP Error: ${response.status} ${response.statusText}`);
        return {
          status: "UNAVAILABLE",
          hasUnsafeUrl: false,
          urlsChecked: urls.map((u) => ({ url: u, isThreat: null })),
          message: `Google Safe Browsing service responded with HTTP ${response.status}.`,
        };
      }

      // 2. Read raw binary response buffer
      // Google Safe Browsing v5 returns Content-Type: application/x-protobuf
      const arrayBuf = await response.arrayBuffer();
      const rawBuffer = Buffer.from(arrayBuf);

      // 3. Decode the Protocol Buffers payload safely
      let decoded: DecodedSearchUrlsResponse;
      try {
        decoded = decodeSearchUrlsResponse(rawBuffer);
      } catch (decodeErr) {
        console.error("🔥 Google Safe Browsing protobuf decoding error:", decodeErr);
        return {
          status: "UNAVAILABLE",
          hasUnsafeUrl: false,
          urlsChecked: urls.map((u) => ({ url: u, isThreat: null })),
          message: "Could not decode Google Safe Browsing response payload.",
        };
      }

      // 4. Check if decoded threats array has matches
      if (decoded.threats && decoded.threats.length > 0) {
        foundAnyThreat = true;

        // Match threat by canonical host/path or stripped protocol
        const strippedQueryUrl = url.replace(/^https?:\/\//i, "");
        const threatMatch = decoded.threats.find(
          (t) =>
            t.url === url ||
            t.url === strippedQueryUrl ||
            url.includes(t.url) ||
            strippedQueryUrl.includes(t.url)
        ) || decoded.threats[0];

        results.push({
          url,
          isThreat: true,
          threatDetails: threatMatch.threatTypes.join(", ") || "Known Unsafe URL",
        });
      } else {
        // No threats found in protobuf — Google confirmed clean
        results.push({
          url,
          isThreat: false,
        });
      }
    } catch (networkErr) {
      // 5. Diagnose network connection failures (offline, DNS failure, timeout)
      console.error("🔥 Google Safe Browsing network connection error:", networkErr instanceof Error ? networkErr.message : networkErr);
      return {
        status: "UNAVAILABLE",
        hasUnsafeUrl: false,
        urlsChecked: urls.map((u) => ({ url: u, isThreat: null })),
        message: "Could not complete URL check. Unable to reach Google Safe Browsing network.",
      };
    }
  }

  return {
    status: "CHECK_COMPLETED",
    hasUnsafeUrl: foundAnyThreat,
    urlsChecked: results,
    message: foundAnyThreat
      ? "Google Safe Browsing identified one or more URLs as unsafe!"
      : "No known unsafe URLs reported by Google Safe Browsing.",
  };
};
