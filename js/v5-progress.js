
const box = document.getElementById('global-count');
const FYI = document.getElementById('progress-note');
const station = 5;
let configRequest;
let refreshing = false;
let isDemo = () => false;
let stopped = false;
async function config() {
  if (!configRequest) {
    configRequest = (async () => {
      const response = await fetch('./data/progress-v5.json', {signal:AbortSignal.timeout(4000)});
      if (!response.ok) return null;
      const {apiUrl,publishableKey} = await response.json();
      if (apiUrl !== 'https://dqskpereaqhyyqgpgmkz.supabase.co' || !publishableKey?.startsWith('sb_publishable_')) return null;
      return {base:`${apiUrl}/rest/v1/race_progress`, headers:{apikey:publishableKey}};
    })().catch(() => null);
  }
  const result = await configRequest;
  if (!result) configRequest = null;
  return result;
}

async function refresh() {
  if (!navigator.onLine || isDemo()) { box.hidden = true; return; }
  if (document.hidden || refreshing || stopped) return;
  refreshing = true;
  try {
    const service = await config();
    if (!service || isDemo()) return;
    const teams = new Map();
    for (let offset = 0; ; offset += 500) {
      const query = new URLSearchParams({select:'team_name,station',order:'id.asc',limit:'500',offset:String(offset)});
      const result = await fetch(`${service.base}?${query}`, {headers:service.headers, cache:'no-store', signal:AbortSignal.timeout(4000)});
      if (!result.ok) { stopped = true; box.hidden = true; return; }
      const rows = await result.json();
      for (const {team_name:team,station:finished} of rows) {
        if (typeof team !== 'string' || ![1,2,3,4,5,6].includes(finished)) continue;
        if (!teams.has(team)) teams.set(team,new Set());
        teams.get(team).add(finished);
      }
      if (rows.length < 500) break;
    }
    const count = [...teams.values()].filter(stations => stations.size === 6).length;
    if (!navigator.onLine || isDemo()) return;
    box.textContent = count === 1 ? 'קבוצה אחת כבר סיימה את המרוץ' : `${count} קבוצות כבר סיימו את המרוץ`;
    box.hidden = false;
  } catch { box.hidden = true; }
  finally { refreshing = false; }
}

export function setupProgress(checkDemo) {
  isDemo = checkDemo;
  FYI.hidden = false;
  window.addEventListener('offline', () => { box.hidden = true; });
  window.addEventListener('online', () => { stopped = false; void refresh(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refresh(); });
  window.addEventListener('station05-demo', () => { if (isDemo()) box.hidden = true; else void refresh(); });
  void refresh();
  setInterval(refresh, 45_000);
}

export async function reportProgress() {
  if (isDemo()) return;
  window.dispatchEvent(new Event('race:station-complete'));
  if (!navigator.onLine) return;
  const team_name = window.RaceFreeEntry?.progressTeam() || 'קבוצה';
  try {
    const service = await config();
    if (!service || !navigator.onLine) return;
    const response = await fetch(service.base, {method:'POST', headers:{...service.headers,'Content-Type':'application/json',Prefer:'return=minimal'}, body:JSON.stringify({team_name,station}), keepalive:true, signal:AbortSignal.timeout(4000)});
    if (response.ok) void refresh();
  } catch { /* Never interrupts an earned pass. */ }
}
