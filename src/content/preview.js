// Markdown body for the weekly approval Pull Request.
const PLATFORM_ICON = { facebook: '📘', instagram: '📸', threads: '🧵', linkedin: '💼', telegram: '✈️' };

export function previewMarkdown(batches, { settings, dryRun }) {
  const repo = process.env.GITHUB_REPOSITORY;
  const ref = process.env.PREVIEW_REF || 'main';
  const img = (f) => (repo ? `https://raw.githubusercontent.com/${repo}/${ref}/${f}` : f);
  const cell = (s) => String(s).replace(/\|/g, '\\|').replace(/\n+/g, '<br>');

  let md = `## Hafte ki posts — approval\n\n`;
  md += `**Merge = approve.** Merge karte hi ye posts queue mein chali jayengi aur apne waqt pe publish hongi`;
  md += dryRun ? ' (abhi **DRY_RUN** on hai, asal mein kuch post nahi hoga).\n' : '.\n';
  md += `Koi post pasand nahi? Us file (\`content/queue/...json\`) mein se wo post hata dein ya caption badal dein, phir merge karein. Poora batch nahi chahiye to PR close kar dein.\n\n`;
  md += `Approval mode: \`${settings.approval_mode}\` · times are Riyadh (Pakistan = +2h)\n\n`;
  for (const b of batches) {
    md += `### ${b.app} — ${b.week} (${b.posts.length} posts, source: ${b.source})\n\n`;
    md += `| When | Platform | Lang | Type | Caption | Image |\n|---|---|---|---|---|---|\n`;
    for (const p of b.posts) {
      const when = p.scheduled_at.slice(5, 16).replace('T', ' ');
      const images = (p.images || []).map((f) => `<img src="${img(f)}" width="160">`).join(' ');
      const text = `${p.caption}<br><br>${p.hashtags.join(' ')}`;
      md += `| ${when} | ${PLATFORM_ICON[p.platform] || ''} ${p.platform} | ${p.language} | ${p.type} | ${cell(text)} | ${images} |\n`;
    }
    md += '\n';
  }
  return md;
}
