// ============================================================
// SmartHome 3D — Persistent Database API (Vercel Serverless)
// Storage: Vercel Global Config (Edge Config) via REST API
// Fallback: Gracefully returns empty → client uses localStorage
// ============================================================

const EDGE_CONFIG_ID = process.env.EDGE_CONFIG_ID || '';
const VERCEL_API_TOKEN = process.env.VERCEL_API_TOKEN || '';
const ITEM_KEY = 'smarthome_database_v2';

function corsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

async function ecGet() {
  if (!EDGE_CONFIG_ID || !VERCEL_API_TOKEN) return null;
  const url = `https://api.vercel.com/v1/edge-config/${EDGE_CONFIG_ID}/items/${ITEM_KEY}`;
  const r = await fetch(url, {
    headers: { Authorization: `Bearer ${VERCEL_API_TOKEN}` },
  });
  if (!r.ok) return null;
  const json = await r.json();
  return json?.value ?? null;
}

async function ecSet(payload) {
  if (!EDGE_CONFIG_ID || !VERCEL_API_TOKEN) return false;
  const url = `https://api.vercel.com/v1/edge-config/${EDGE_CONFIG_ID}/items`;
  const r = await fetch(url, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${VERCEL_API_TOKEN}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      items: [{ operation: 'upsert', key: ITEM_KEY, value: payload }],
    }),
  });
  return r.ok;
}

export default async function handler(req, res) {
  corsHeaders(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  // ── GET ──────────────────────────────────────────────────
  if (req.method === 'GET') {
    try {
      const data = await ecGet();
      if (data && Array.isArray(data.rooms) && data.rooms.length > 0) {
        return res.status(200).json({ exists: true, data });
      }
    } catch (err) {
      console.warn('[DB GET] Edge Config error:', err?.message);
    }
    // Graceful fallback — client-side localStorage handles persistence
    return res.status(200).json({ exists: false, data: null });
  }

  // ── POST ─────────────────────────────────────────────────
  if (req.method === 'POST') {
    try {
      const payload = req.body;
      if (!payload || typeof payload !== 'object') {
        return res.status(400).json({ error: 'Invalid JSON body' });
      }
      const ok = await ecSet(payload);
      return res.status(200).json({
        success: true,
        persisted: ok,
        savedAt: new Date().toISOString(),
      });
    } catch (err) {
      console.warn('[DB POST] Edge Config error:', err?.message);
      // Client-side localStorage still saved it, so return success
      return res.status(200).json({ success: true, persisted: false, savedAt: new Date().toISOString() });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
