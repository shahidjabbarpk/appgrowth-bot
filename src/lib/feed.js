// Jobs-feed health (pure): age of the feed and failing sources from the scraper's meta.json.
// knownBlocked = sources that block GitHub runners (reported, not alerted, until the local feed bot runs).
export function feedProblems({ meta = {}, feed = {}, now = new Date(), maxAgeHours = 6, knownBlocked = [] }) {
  const updated = Date.parse(feed.updatedAt || meta.updatedAt || 0);
  const ageHours = updated ? Math.round(((now - updated) / 3600e3) * 10) / 10 : Infinity;
  const bad = Object.entries(meta.sources || {}).filter(([, s]) => s && s.ok === false).map(([name, s]) => ({ name, error: String(s.error || '').replace(/\(Caused by.*$/, '').slice(0, 80) }));
  return {
    ageHours,
    stale: ageHours > maxAgeHours,
    failing: bad.filter((s) => !knownBlocked.includes(s.name)),
    blocked: bad.filter((s) => knownBlocked.includes(s.name)).map((s) => s.name),
  };
}
