import dns from 'node:dns/promises';
import net from 'node:net';
import { Router } from 'express';
import { db } from '../db.ts';
import { requireAuth, type AuthenticatedRequest } from '../auth.ts';
import { proxyRequestSchema } from '../../src/lib/validators.ts';

function isPrivateOrBlockedIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split('.').map(Number);
    if (parts.length !== 4) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const normalized = ip.toLowerCase();
    if (normalized === '::1' || normalized === '::') return true;
    if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
    if (normalized.startsWith('fe80')) return true;
    if (normalized.startsWith('::ffff:')) {
      const ipv4Part = normalized.replace('::ffff:', '');
      return isPrivateOrBlockedIp(ipv4Part);
    }
    return false;
  }
  return true;
}

async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('يُسمح فقط ببروتوكول HTTP أو HTTPS');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === 'localhost' ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal') ||
    hostname === 'metadata.google.internal'
  ) {
    throw new Error('الوصول إلى العناوين المحلية أو الداخلية محظور لأسباب أمنية');
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrBlockedIp(hostname)) {
      throw new Error('الوصول إلى عناوين الشبكة الخاصة محظور');
    }
    return parsed;
  }

  const records = await dns.lookup(hostname, { all: true });
  if (!records || records.length === 0) {
    throw new Error('تعذر حل اسم النطاق المطلوب');
  }
  for (const record of records) {
    if (isPrivateOrBlockedIp(record.address)) {
      throw new Error('العنوان يشير إلى شبكة داخلية غير مسموح بالوصول إليها');
    }
  }

  return parsed;
}

export const proxyRouter = Router();

proxyRouter.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const parsedBody = proxyRequestSchema.safeParse(req.body);
  if (!parsedBody.success) {
    res.status(400).json({
      success: false,
      error: parsedBody.error.issues[0]?.message || 'بيانات الطلب غير صالحة',
    });
    return;
  }

  const { endpointId, method, url, headers, body } = parsedBody.data;

  try {
    const safeUrl = await assertSafePublicUrl(url);
    const start = performance.now();

    const cleanHeaders: Record<string, string> = {};
    for (const [k, v] of Object.entries(headers)) {
      if (k.toLowerCase() !== 'host' && k.toLowerCase() !== 'cookie') {
        cleanHeaders[k] = v;
      }
    }

    const fetchOptions: RequestInit = {
      method,
      headers: cleanHeaders,
      signal: AbortSignal.timeout(10000),
      redirect: 'error',
    };

    if (method !== 'GET' && body && body.trim().length > 0) {
      fetchOptions.body = body;
      if (!Object.keys(cleanHeaders).some((h) => h.toLowerCase() === 'content-type')) {
        cleanHeaders['Content-Type'] = 'application/json';
      }
    }

    const response = await fetch(safeUrl.toString(), fetchOptions);
    const latencyMs = Math.max(1, Math.round(performance.now() - start));
    const text = await response.text();
    const cappedText = text.length > 250000 ? `${text.slice(0, 250000)}\n... [تم اقتصار الاستجابة]` : text;

    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      responseHeaders[key] = value;
    });

    if (endpointId) {
      const existing = db
        .prepare('SELECT avg_latency_ms as avgLatencyMs FROM api_endpoints WHERE id = ?')
        .get(endpointId) as { avgLatencyMs: number } | undefined;

      if (existing) {
        const nextAvg =
          existing.avgLatencyMs > 0
            ? Math.round((existing.avgLatencyMs + latencyMs) / 2)
            : latencyMs;
        db.prepare(
          `UPDATE api_endpoints
           SET avg_latency_ms = ?, last_status = ?, last_tested_at = ?
           WHERE id = ?`
        ).run(nextAvg, response.status, new Date().toISOString(), endpointId);
      }
    }

    res.json({
      success: true,
      data: {
        status: response.status,
        statusText: response.statusText,
        latencyMs,
        headers: responseHeaders,
        body: cappedText,
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'فشل تنفيذ الطلب الخارجي';
    res.status(400).json({ success: false, error: message });
  }
});
