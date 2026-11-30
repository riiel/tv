// Ühine Upstash Redis (Vercel → Storage) abiline
// Upstash REST seaded: nimi võib olla eesliitega (nt STORAGE_KV_REST_API_URL), otsime ise üles
export const kv = () => {
  const env = process.env;
  const keys = Object.keys(env);
  const urlKey = ['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL'].find(k => env[k]) ||
    keys.find(k => /(KV_REST_API_URL|REDIS_REST_URL)$/.test(k) && env[k]);
  if (!urlKey) return null;
  const base = urlKey.replace(/(KV_REST_API_URL|UPSTASH_REDIS_REST_URL|REDIS_REST_URL)$/, '');
  const tokKey = [base + 'KV_REST_API_TOKEN', base + 'UPSTASH_REDIS_REST_TOKEN', base + 'REDIS_REST_TOKEN', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN']
    .find(k => env[k] && !/READ_ONLY/.test(k)) || keys.find(k => /(KV_REST_API_TOKEN|REDIS_REST_TOKEN)$/.test(k) && !/READ_ONLY/.test(k) && env[k]);
  return tokKey ? { url: env[urlKey].replace(/\/$/, ''), token: env[tokKey] } : null;
};
export async function kvCmd(cmd) {
  const k = kv(); if (!k) return null;
  try {
    const r = await fetch(k.url, { method: 'POST', headers: { Authorization: 'Bearer ' + k.token, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
    const j = await r.json();
    return j ? j.result : null;
  } catch { return null; }
}
