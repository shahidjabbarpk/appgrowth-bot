// HTML post templates. Each returns a full HTML page sized W x H.
// ctx: { app, post, W, H, fonts (data URLs), iconUrl, shotUrls[], rtl, lang }
const esc = (s = '') => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const FOOTER = {
  en: 'Available on Google Play',
  ur: 'گوگل پلے پر دستیاب',
  ar: 'متوفر على Google Play',
  hi: 'Google Play पर उपलब्ध',
  bn: 'Google Play-তে পাওয়া যাচ্ছে',
};

function base(ctx, body, extraCss = '') {
  const { W, H, fonts: f, rtl, lang, app } = ctx;
  const c = app.brand_colors;
  const script = lang === 'ur' ? "'Nastaliq'" : lang === 'ar' ? "'Naskh'" : "'NotoSans'";
  return `<!doctype html><html lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><style>
@font-face{font-family:NotoSans;src:url(${f.sans400});font-weight:400}
@font-face{font-family:NotoSans;src:url(${f.sans700});font-weight:700}
@font-face{font-family:NotoSans;src:url(${f.sans800});font-weight:800}
@font-face{font-family:Naskh;src:url(${f.naskh400});font-weight:400}
@font-face{font-family:Naskh;src:url(${f.naskh700});font-weight:700}
@font-face{font-family:Nastaliq;src:url(${f.nastaliq400});font-weight:400}
@font-face{font-family:Nastaliq;src:url(${f.nastaliq700});font-weight:700}
*{box-sizing:border-box;margin:0;padding:0}
:root{--p:${c.primary};--s:${c.secondary};--a:${c.accent}}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{font-family:${script},NotoSans,sans-serif;color:var(--s);background:var(--p);position:relative}
.h{font-weight:800;line-height:${lang === 'ur' ? 1.9 : 1.15};letter-spacing:${lang === 'en' ? '-1px' : '0'}}
.sub{font-weight:400;opacity:.92;line-height:${lang === 'ur' ? 2 : 1.35}}
.foot{position:absolute;left:0;right:0;bottom:0;height:120px;display:flex;align-items:center;gap:22px;padding:0 60px;background:rgba(0,0,0,.18)}
.foot img{width:72px;height:72px;border-radius:18px;background:#fff}
.foot .n{font-family:NotoSans;font-weight:700;font-size:34px;direction:ltr}
.foot .g{font-size:${lang === 'ur' ? 26 : 28}px;opacity:.9}
.phone{border-radius:56px;background:#111;padding:16px;box-shadow:0 30px 80px rgba(0,0,0,.45)}
.phone img{display:block;width:100%;border-radius:42px}
${extraCss}
</style></head><body>${body}
<div class="foot"><img src="${ctx.iconUrl}"><div><div class="n">${esc(app.name)}</div><div class="g">${FOOTER[lang] || FOOTER.en}</div></div></div>
</body></html>`;
}

const fit = (text, big, small, limit) => ((text || '').length > limit ? small : big);

export const templates = {
  // Headline left/top, phone on the side
  hero(ctx) {
    const { post, shotUrls, rtl } = ctx;
    return base(ctx, `
<div style="position:absolute;inset:0;background:radial-gradient(circle at ${rtl ? '20%' : '80%'} 30%,var(--a) 0,transparent 55%);opacity:.35"></div>
<div style="position:absolute;top:90px;${rtl ? 'right' : 'left'}:60px;width:520px">
  <div class="h" style="font-size:${fit(post.image_text, 78, 60, 26)}px">${esc(post.image_text)}</div>
  ${post.image_sub ? `<div class="sub" style="font-size:36px;margin-top:28px">${esc(post.image_sub)}</div>` : ''}
  <div style="margin-top:40px;width:120px;height:10px;border-radius:5px;background:var(--a)"></div>
</div>
${shotUrls[0] ? `<div class="phone" style="position:absolute;${rtl ? 'left' : 'right'}:50px;top:110px;width:440px;overflow:hidden"><img src="${shotUrls[0]}"></div>` : ''}`);
  },

  // Phone centered under headline
  phone(ctx) {
    const { post, shotUrls } = ctx;
    return base(ctx, `
<div style="position:absolute;inset:0;background:linear-gradient(180deg,var(--p) 0%,#000 140%)"></div>
<div style="position:absolute;top:70px;left:60px;right:60px;text-align:center">
  <div class="h" style="font-size:${fit(post.image_text, 66, 54, 30)}px">${esc(post.image_text)}</div>
  ${post.image_sub ? `<div class="sub" style="font-size:32px;margin-top:14px">${esc(post.image_sub)}</div>` : ''}
</div>
${shotUrls[0] ? `<div class="phone" style="position:absolute;left:50%;transform:translateX(-50%);top:${post.image_sub ? 330 : 270}px;width:470px;height:900px;overflow:hidden"><img src="${shotUrls[0]}"></div>` : ''}`);
  },

  // Text card with a big number / tip icon
  tip(ctx) {
    const { post, rtl } = ctx;
    return base(ctx, `
<div style="position:absolute;inset:60px 60px 180px;border-radius:48px;background:var(--s);color:var(--p);padding:80px 70px">
  <div style="width:130px;height:130px;border-radius:65px;background:var(--a);color:#111;display:flex;align-items:center;justify-content:center;font:800 80px NotoSans">💡</div>
  <div class="h" style="font-size:${fit(post.image_text, 76, 60, 28)}px;margin-top:60px">${esc(post.image_text)}</div>
  ${post.image_sub ? `<div class="sub" style="font-size:40px;margin-top:40px;color:#333">${esc(post.image_sub)}</div>` : ''}
  <div style="position:absolute;bottom:60px;${rtl ? 'left' : 'right'}:70px;font:800 160px NotoSans;opacity:.08">TIP</div>
</div>`);
  },

  // Question card
  question(ctx) {
    const { post } = ctx;
    return base(ctx, `
<div style="position:absolute;inset:0;background:repeating-linear-gradient(45deg,rgba(255,255,255,.04) 0 40px,transparent 40px 80px)"></div>
<div style="position:absolute;top:90px;left:0;right:0;text-align:center;font:800 260px NotoSans;color:var(--a)">?</div>
<div style="position:absolute;top:420px;left:80px;right:80px;text-align:center">
  <div class="h" style="font-size:${fit(post.image_text, 72, 58, 30)}px">${esc(post.image_text)}</div>
  ${post.image_sub ? `<div class="sub" style="font-size:36px;margin-top:30px">${esc(post.image_sub)}</div>` : ''}
</div>`);
  },

  // Diagonal split, screenshot tilted
  split(ctx) {
    const { post, shotUrls, rtl } = ctx;
    return base(ctx, `
<div style="position:absolute;inset:0;background:linear-gradient(${rtl ? '-' : ''}115deg,var(--p) 0 55%,var(--a) 55% 100%)"></div>
<div style="position:absolute;top:110px;${rtl ? 'right' : 'left'}:60px;width:560px">
  <div class="h" style="font-size:${fit(post.image_text, 74, 58, 28)}px">${esc(post.image_text)}</div>
  ${post.image_sub ? `<div class="sub" style="font-size:34px;margin-top:26px">${esc(post.image_sub)}</div>` : ''}
</div>
${shotUrls[0] ? `<div class="phone" style="position:absolute;${rtl ? 'left' : 'right'}:40px;top:300px;width:400px;height:800px;overflow:hidden;transform:rotate(${rtl ? '' : '-'}6deg)"><img src="${shotUrls[0]}"></div>` : ''}`);
  },

  // Greeting card for local occasions (no flags/logos, simple pattern)
  occasion(ctx) {
    const { post } = ctx;
    return base(ctx, `
<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 35%,var(--a) 0,transparent 60%);opacity:.45"></div>
<div style="position:absolute;inset:50px 50px 170px;border:6px solid var(--a);border-radius:40px"></div>
<div style="position:absolute;top:0;left:0;right:0;height:300px;display:flex;justify-content:center;align-items:center;font-size:150px">✨</div>
<div style="position:absolute;top:330px;left:100px;right:100px;text-align:center">
  <div class="h" style="font-size:${fit(post.image_text, 84, 66, 24)}px">${esc(post.image_text)}</div>
  ${post.image_sub ? `<div class="sub" style="font-size:38px;margin-top:36px">${esc(post.image_sub)}</div>` : ''}
</div>`);
  },

  // App update / news badge
  update(ctx) {
    const { post, shotUrls, rtl } = ctx;
    return base(ctx, `
<div style="position:absolute;top:70px;${rtl ? 'right' : 'left'}:60px;background:var(--a);color:#111;border-radius:40px;padding:${ctx.lang === 'ur' ? '4px 34px 16px' : '14px 34px'};font-size:34px;font-weight:700">${ctx.lang === 'ur' ? 'نئی اپڈیٹ' : ctx.lang === 'ar' ? 'تحديث جديد' : 'UPDATE'}</div>
<div style="position:absolute;top:190px;${rtl ? 'right' : 'left'}:60px;right:60px">
  <div class="h" style="font-size:${fit(post.image_text, 70, 56, 30)}px">${esc(post.image_text)}</div>
  ${post.image_sub ? `<div class="sub" style="font-size:34px;margin-top:20px">${esc(post.image_sub)}</div>` : ''}
</div>
${shotUrls[0] ? `<div class="phone" style="position:absolute;left:50%;transform:translateX(-50%);top:500px;width:520px;height:700px;overflow:hidden;border-bottom-left-radius:0;border-bottom-right-radius:0"><img src="${shotUrls[0]}"></div>` : ''}`);
  },

  // One carousel slide (rendered once per screenshot)
  carousel(ctx) {
    const { post, shotUrls, slide = 0, slides = 1 } = ctx;
    const title = slide === 0 ? post.image_text : post.image_sub || post.image_text;
    return base(ctx, `
<div style="position:absolute;inset:0;background:linear-gradient(160deg,var(--p),#000 150%)"></div>
<div style="position:absolute;top:60px;left:60px;right:60px;display:flex;justify-content:space-between;align-items:center">
  <div class="h" style="font-size:${fit(title, 58, 46, 30)}px;max-width:820px">${esc(title)}</div>
  <div style="font:700 36px NotoSans;background:var(--a);color:#111;border-radius:30px;padding:8px 24px;direction:ltr">${slide + 1}/${slides}</div>
</div>
${shotUrls[slide] ? `<div class="phone" style="position:absolute;left:50%;transform:translateX(-50%);top:260px;width:480px;height:940px;overflow:hidden"><img src="${shotUrls[slide]}"></div>` : ''}`);
  },
};
