const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

declare const Deno: any;

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

// Configurações para sites grandes
const MAX_IMAGES = 500;
const MAX_TOTAL_BYTES = 50000000; // 50MB
const MAX_PER_IMAGE = 2000000; // 2MB
const MAX_CSS_SIZE = 2000000; // 2MB
const MAX_JS_SIZE = 5000000; // 5MB
const PAGE_TIMEOUT = 30000; // 30s per page
const TOTAL_TIMEOUT = 140000; // 140s total (Deno limit is ~150s)
const MAX_PAGES = 100; // max pages to crawl
const MAX_DEPTH = 3; // max crawl depth

const imgMap = new Map();
const collectedUrls = new Set();

function rewriteRelative(html, base) {
  const attrs = ["src", "href", "srcset", "poster", "data-src", "data-bg", "action", "data-original", "data-lazy-src", "data-srcset", "data-image", "data-img"];
  let out = html;
  for (const attr of attrs) {
    const re = new RegExp(`(${attr}=["'])([^"']+)(["'])`, "gi");
    out = out.replace(re, (m, pre, val, post) => {
      if (/^(https?:|data:|mailto:|tel:|#|javascript:|blob:)/i.test(val)) return m;
      try { return pre + new URL(val, base).href + post; } catch { return m; }
    });
  }
  // Handle srcset separately (comma-separated)
  out = out.replace(/srcset=["']([^"']+)["']/gi, (m, val) => {
    const parts = val.split(",").map(p => {
      const [url, ...rest] = p.trim().split(/\s+/);
      if (/^(https?:|data:)/i.test(url)) return p.trim();
      try { return new URL(url, base).href + (rest.length ? " " + rest.join(" ") : ""); } catch { return p.trim(); }
    });
    return `srcset="${parts.join(", ")}"`;
  });
  return out;
}

function collectImageUrls(html, css) {
  const urls = [];
  const add = (u) => {
    if (!/^https?:/i.test(u)) return;
    // Skip tiny images (tracking pixels) but allow SVG for icons/logos
    if (/\.(gif)(?:\?|$)/i.test(u)) return;
    if (!collectedUrls.has(u) && !imgMap.has(u)) { collectedUrls.add(u); urls.push(u); }
  };
  // Image attributes
  const attrRe = /(src|poster|data-src|data-bg|data-original|data-lazy|data-lazy-src|data-srcset|data-image|data-img|data-background)=["']([^"']+)["']/gi;
  let m;
  while ((m = attrRe.exec(html)) !== null) add(m[2]);
  // srcset
  const srcsetRe = /srcset=["']([^"']+)["']/gi;
  while ((m = srcsetRe.exec(html)) !== null) {
    const parts = m[1].split(",");
    for (const p of parts) {
      const url = p.trim().split(/\s+/)[0];
      if (url) add(url);
    }
  }
  // Inline styles
  const styleRe = /style=["'][^"']*url\((["']?)([^)"']+)\1\)/gi;
  while ((m = styleRe.exec(html)) !== null) add(m[2].trim());
  // CSS background-image
  const bgImageRe = /background(?:-image)?\s*:\s*url\((["']?)([^)"']+)\1\)/gi;
  while ((m = bgImageRe.exec(html)) !== null) add(m[2].trim());
  // CSS urls
  const cssRe = /url\((["']?)([^)"']+)\1\)/gi;
  while ((m = cssRe.exec(css)) !== null) add(m[2].trim());
  return urls;
}

async function downloadImages(urls) {
  const results = [];
  let downloaded = 0;
  let totalBytes = 0;
  const batch = 20; // Increased parallel downloads
  for (let i = 0; i < urls.length && downloaded < MAX_IMAGES; i += batch) {
    const chunk = urls.slice(i, i + batch);
    const done = await Promise.all(chunk.map(async (u) => {
      if (downloaded >= MAX_IMAGES) return null;
      try {
        const r = await fetch(u, {
          headers: { "User-Agent": UA, "Referer": "https://www.google.com/", "Accept": "image/avif,image/webp,image/*,*/*;q=0.8" },
          signal: AbortSignal.timeout(15000),
        });
        if (!r.ok) return null;
        const buf = await r.arrayBuffer();
        if (!buf.byteLength || buf.byteLength > MAX_PER_IMAGE) return null;
        if (totalBytes + buf.byteLength > MAX_TOTAL_BYTES) return null;
        const ct = r.headers.get("content-type") || "image/jpeg";
        const bytes = new Uint8Array(buf);
        // Deno-compatible base64 encoding
        let bin = "";
        for (let j = 0; j < bytes.length; j++) {
          bin += String.fromCharCode(bytes[j]);
        }
        const base64 = btoa(bin);
        return { u, data: `data:${ct};base64,${base64}`, size: buf.byteLength };
      } catch {
        return null;
      }
    }));
    for (const d of done) {
      if (d) { results.push(d); downloaded++; totalBytes += d.size; }
    }
  }
  for (const d of results) imgMap.set(d.u, d.data);
  return results.length;
}

function inlineImages(html, css) {
  let out = html;
  out = out.replace(/(src|poster|data-src|data-bg|data-original|data-lazy|data-lazy-src|data-srcset|data-image|data-img|data-background)=["']([^"']+)["']/gi, (m, attr, val) =>
    imgMap.has(val) ? `${attr}="${imgMap.get(val)}"` : m);
  out = out.replace(/srcset=["'][^"']*["']/gi, (m) => {
    const val = m.slice(8, -1);
    let replaced = false;
    const parts = val.split(",").map((p) => p.trim());
    const newParts = parts.map((p) => {
      const sp = p.split(/\s+/);
      if (imgMap.has(sp[0])) { replaced = true; return `${imgMap.get(sp[0])} ${sp.slice(1).join(" ")}`.trim(); }
      return p;
    });
    return replaced ? `srcset="${newParts.join(", ")}"` : m;
  });
  out = out.replace(/(style=["'])([^"']*)(["'])/gi, (m, pre, style, post) => {
    if (!/url\(/i.test(style)) return m;
    let changed = false;
    const ns = style.replace(/url\((["']?)([^)"']+)\1\)/gi, (u, q, url) => {
      const uu = url.trim();
      if (imgMap.has(uu)) { changed = true; return `url(${q}${imgMap.get(uu)}${q})`; }
      return u;
    });
    return changed ? pre + ns + post : m;
  });
  let ncss = css;
  if (css && /url\(/i.test(css)) {
    ncss = css.replace(/url\((["']?)([^)"']+)\1\)/gi, (u, q, url) => {
      const uu = url.trim();
      return imgMap.has(uu) ? `url(${q}${imgMap.get(uu)}${q})` : u;
    });
  }
  return { html: out, css: ncss };
}

// Clean up hashed/obfuscated class names that break when CSS is inlined
function normalizeClasses(html) {
  // Remove webpack-style hashed classes from HTML (keep semantic ones)
  // This is a light normalization - just removes data-attributes that cause issues
  return html
    .replace(/data-(react-|vue-|next-|astro-|svelte-)[^="']*(=["'][^"']*["'])?/gi, "")
    .replace(/\s+/g, " ")
    .replace(/>\s+</g, "><");
}

async function fetchPage(url) {
  const res = await fetch(url, {
    redirect: "follow",
    headers: {
      "User-Agent": UA,
      "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
      "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
      "Accept-Encoding": "gzip, deflate, br",
    },
    signal: AbortSignal.timeout(PAGE_TIMEOUT),
  });
  if (!res.ok) return null;
  const finalUrl = res.url || url;
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("html")) return null;

  let html = await res.text();
  if (!html || html.length < 50) return null;

  const baseUrl = new URL(finalUrl);
  const base = baseUrl.origin + (baseUrl.pathname.replace(/[^/]*$/, "") || "/");
  html = rewriteRelative(html, base);

  // Normalize framework-specific attributes
  html = normalizeClasses(html);

  let css = "";
  const linkRe = /<link[^>]*rel=["']?stylesheet["']?[^>]*href=["']([^"']+)["'][^>]*>/gi;
  let lm;
  while ((lm = linkRe.exec(html)) !== null && css.length < MAX_CSS_SIZE) {
    const href = lm[1];
    if (!/^https?:/i.test(href)) continue;
    try {
      const cr = await fetch(href, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(PAGE_TIMEOUT) });
      const ct = cr.headers.get("content-type") || "";
      if (cr.ok && (ct.includes("text/css") || cr.url.endsWith(".css"))) {
        const cssText = await cr.text();
        // Remove sourceMappingURL comments that break inlining
        const cleanCss = cssText.replace(/\/\*# sourceMappingURL=[^*]*\*\//g, "");
        // Only add if it doesn't exceed limit
        if (css.length + cleanCss.length < MAX_CSS_SIZE) {
          css += "\n/* fonte: " + href + " */\n" + cleanCss;
        }
      }
      html = html.replace(lm[0], "");
    } catch {
      // mantém o link original
    }
  }

  let js = "";
  let jsBytes = 0;
  const scriptRe = /<script[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi;
  let sm;
  let inlinedCount = 0;
  while ((sm = scriptRe.exec(html)) !== null && inlinedCount < 30) {
    const src = sm[1];
    if (!/^https?:/i.test(src)) { scriptRe.lastIndex = sm.index + sm[0].length; continue; }
    try {
      const sr = await fetch(src, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(PAGE_TIMEOUT) });
      if (sr.ok) {
        const text = await sr.text();
        if (text.length < 2000000) {
          // Skip module scripts, analytics, webpack runtime
          if (/^\s*(import|export)\s/.test(text.trim()) || /webpackChunk|__webpack_require__|gtag|analytics|dataLayer|clarity|hotjar/i.test(text)) {
            scriptRe.lastIndex = sm.index + sm[0].length;
            continue;
          }
          const safe = text.replace(/<\/script/gi, "<\\x3C/script");
          const inline = "<script>\n/* fonte: " + src + " */\n" + safe + "\n</script>";
          html = html.slice(0, sm.index) + inline + html.slice(sm.index + sm[0].length);
          scriptRe.lastIndex = sm.index + inline.length;
          if (jsBytes < MAX_JS_SIZE) {
            const take = Math.min(safe.length, MAX_JS_SIZE - jsBytes);
            js += "\n/* fonte: " + src + " */\n" + safe.slice(0, take);
            jsBytes += take;
          }
          inlinedCount++;
          continue;
        }
      }
    } catch {
      // mantém o script original
    }
    scriptRe.lastIndex = sm.index + sm[0].length;
  }

  const urls = collectImageUrls(html, css);
  if (urls.length > 0) await downloadImages(urls);
  const inlined = inlineImages(html, css);
  html = inlined.html;
  css = inlined.css;

  // Ensure base href for relative assets we couldn't inline
  if (!/<base[^>]*>/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, `<head$1>\n<base href="${base}">`);
  }

  return { url: finalUrl, html, css, js };
}

// Truncate response to avoid payload size limits
function truncateForResponse(obj, maxSize = 10000000) {
  const str = JSON.stringify(obj);
  if (str.length <= maxSize) return obj;

  // If too large, progressively truncate
  const truncated = { ...obj };
  if (truncated.pages) {
    // Keep first 5 pages full, truncate rest more aggressively
    truncated.pages = truncated.pages.map((p, i) => {
      if (i < 5) return p; // Keep first 5 pages full
      return {
        path: p.path,
        url: p.url,
        html: p.html.slice(0, 100000), // 100KB per page
        css: p.css ? p.css.slice(0, 50000) : "",
        js: p.js ? p.js.slice(0, 50000) : "",
      };
    });
  }
  const newStr = JSON.stringify(truncated);
  if (newStr.length > maxSize) {
    // Keep first 3 pages, truncate others to metadata only
    truncated.pages = truncated.pages.map((p, i) => {
      if (i < 3) return p;
      return {
        path: p.path,
        url: p.url,
        html: "", // No HTML for additional pages
        css: "",
        js: "",
        truncated: true,
      };
    });
  }
  const finalStr = JSON.stringify(truncated);
  if (finalStr.length > maxSize) {
    // Last resort: only first page + sitemap
    return {
      ok: true,
      scraped: true,
      url: obj.url,
      origin: obj.origin,
      pages: obj.pages ? [obj.pages[0]] : [],
      siteMap: obj.siteMap,
      html: obj.pages?.[0]?.html?.slice(0, 200000) || "",
      css: obj.pages?.[0]?.css?.slice(0, 200000) || "",
      js: obj.pages?.[0]?.js?.slice(0, 100000) || "",
      truncated: true,
      totalPages: obj.pages?.length || 0,
    };
  }
  return truncated;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ ok: false, error: "method not allowed" }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const body = await req.json();
    const url = String(body.url || "").trim();
    if (!/^https?:\/\//i.test(url)) {
      return new Response(JSON.stringify({ ok: false, error: "URL inválida" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TOTAL_TIMEOUT);
    const res = await fetch(url, {
      signal: controller.signal,
      redirect: "follow",
      headers: {
        "User-Agent": UA,
        "Accept": "text/html,application/xhtml+xml,*/*;q=0.8",
        "Accept-Language": "pt-BR,pt;q=0.9,en;q=0.8",
        "Accept-Encoding": "gzip, deflate, br",
      },
    });
    clearTimeout(timer);

    const finalUrl = res.url || url;
    if (!res.ok) {
      return new Response(JSON.stringify({ ok: false, error: `Site bloqueou o acesso (HTTP ${res.status})` }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("html")) {
      return new Response(JSON.stringify({ ok: false, error: `O site não retornou HTML (${contentType.split(";")[0]})` }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const mainHtml = await res.text();
    if (!mainHtml || mainHtml.length < 50) {
      return new Response(JSON.stringify({ ok: false, error: "Conteúdo vazio ou bloqueado" }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const origin = new URL(finalUrl).origin;

    const paths = [];
    const depthMap = new Map();
    if (body.crawl) {
      const seen = new Set(["/", "/index.html"]);
      const queue = ["/"];
      depthMap.set("/", 0);

      // BFS crawl for better coverage
      while (queue.length > 0 && seen.size < MAX_PAGES) {
        const currentPath = queue.shift();
        const currentDepth = depthMap.get(currentPath) || 0;

        if (currentDepth >= MAX_DEPTH) continue;

        // Fetch the page to find more links
        try {
          const pageUrl = currentPath === "/" ? finalUrl : origin + currentPath;
          const res = await fetch(pageUrl, {
            headers: { "User-Agent": UA, "Accept": "text/html,application/xhtml+xml,*/*;q=0.8" },
            signal: AbortSignal.timeout(PAGE_TIMEOUT),
          });
          if (res.ok) {
            const pageHtml = await res.text();
            const linkRe = /<a[^>]*href=["']([^"']+)["']/gi;
            let m;
            while ((m = linkRe.exec(pageHtml)) !== null && seen.size < MAX_PAGES) {
              const val = m[1];
              if (!val.startsWith(origin)) continue;
              const path = val.slice(origin.length).split("#")[0].split("?")[0];
              if (!path) continue;
              const norm = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
              if (!seen.has(norm)) {
                seen.add(norm);
                depthMap.set(norm, currentDepth + 1);
                queue.push(norm);
                paths.push(norm);
              }
            }
          }
        } catch {
          // skip page on error
        }
      }

      // Also discover pages from nav/menu structures on main page
      const navPatterns = [
        /<nav[\s\S]*?<\/nav>/gi,
        /<header[\s\S]*?<\/header>/gi,
        /<ul\s+class="[^"]*menu[^"]*"[\s\S]*?<\/ul>/gi,
        /<ul\s+class="[^"]*nav[^"]*"[\s\S]*?<\/ul>/gi,
        /<aside[\s\S]*?<\/aside>/gi,
        /<footer[\s\S]*?<\/footer>/gi,
      ];
      for (const pat of navPatterns) {
        let nm;
        while ((nm = pat.exec(mainHtml)) !== null && seen.size < MAX_PAGES) {
          const section = nm[0];
          const innerLinks = section.matchAll(/<a[^>]*href=["']([^"']+)["']/gi);
          for (const il of innerLinks) {
            const val = il[1];
            if (!val.startsWith(origin)) continue;
            const path = val.slice(origin.length).split("#")[0].split("?")[0];
            if (!path || path === "/") continue;
            const norm = path.length > 1 && path.endsWith("/") ? path.slice(0, -1) : path;
            if (!seen.has(norm)) { seen.add(norm); depthMap.set(norm, 1); queue.push(norm); paths.push(norm); }
          }
        }
      }
    }

    interface PageData {
      path: string;
      url: string;
      html: string;
      css: string;
      js: string;
    }

    const pages: PageData[] = [];
    const seenCss = new Set<string>();
    const seenJs = new Set<string>();
    const seenHtml = new Set<string>();

    const mainPage = await fetchPage(finalUrl);
    if (mainPage) {
      pages.push({ path: "/", ...mainPage });
      seenHtml.add(mainPage.html);
      if (mainPage.css) seenCss.add(mainPage.css);
      if (mainPage.js) seenJs.add(mainPage.js);
    } else {
      pages.push({ path: "/", url: finalUrl, html: mainHtml, css: "", js: "" });
      seenHtml.add(mainHtml);
    }

    for (const p of paths) {
      try {
        const page = await fetchPage(origin + p);
        if (page) {
          if (seenHtml.has(page.html)) continue;
          seenHtml.add(page.html);
          const out: PageData = { path: p, url: page.url, html: page.html, css: "", js: "" };
          if (page.css && !seenCss.has(page.css)) { seenCss.add(page.css); out.css = page.css; }
          if (page.js && !seenJs.has(page.js)) { seenJs.add(page.js); out.js = page.js; }
          pages.push(out);
        }
      } catch {
        // página inacessível — ignora
      }
      if (pages.length >= MAX_PAGES) break;
    }

    // Extract site map with topics for each page
    const siteMap = pages.map((p) => {
      const body = p.html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
      const headings = [...body.matchAll(/<(h[1-6])[^>]*>([\s\S]{0,120}?)<\/\1>/gi)]
        .map((m) => ({ tag: m[1], text: m[2].replace(/<[^>]+>/g, "").trim().slice(0, 100) }))
        .filter((h) => h.text.length > 2)
        .slice(0, 20);
      const title = (p.html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.replace(/<[^>]+>/g, "").trim().slice(0, 120) || "";
      const sections = [...body.matchAll(/<section[^>]*class=["']([^"']+)["'][^>]*>/gi)]
        .map((m) => m[1].replace(/[^a-z0-9\s-]/gi, "").trim().slice(0, 60))
        .filter(Boolean)
        .slice(0, 15);
      return { path: p.path, title, headings, sections };
    });

    const responseData = {
      ok: true,
      scraped: pages.length > 0,
      url: finalUrl,
      origin,
      pages,
      siteMap,
      html: pages[0].html,
      css: pages[0].css,
      js: pages[0].js,
    };

    const truncatedData = truncateForResponse(responseData);

    return new Response(JSON.stringify(truncatedData), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    const msg = String(e?.message || e);
    return new Response(JSON.stringify({ ok: false, error: msg.includes("abort") ? "Tempo esgotado ao buscar o site" : `Erro ao buscar: ${msg.slice(0, 200)}` }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});