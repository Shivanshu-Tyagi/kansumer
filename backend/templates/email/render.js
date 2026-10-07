const fs = require('fs');
const path = require('path');

/**
 * Minimal, dependency-free template renderer for the email templates.
 *
 *   {{name}}            -> HTML-escaped value (dot paths allowed: {{order.number}})
 *   {{{html}}}          -> raw (unescaped) value - only for trusted, pre-built HTML
 *   {{#if flag}}...{{/if}}
 *   {{#each items}}...{{this.title}}...{{/each}}   ({{@index}} also available)
 */

const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const lookup = (ctx, pathExpr) => {
  if (pathExpr === 'this') return ctx.this !== undefined ? ctx.this : ctx;
  const parts = pathExpr.split('.');
  let cur = parts[0] === 'this' ? (ctx.this !== undefined ? ctx.this : ctx) : ctx;
  for (const part of parts[0] === 'this' ? parts.slice(1) : parts) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[part];
  }
  return cur;
};

const truthy = (v) => !!v && !(Array.isArray(v) && v.length === 0);

const BLOCK_RE = /{{#(if|each)\s+([\w.@]+)}}([\s\S]*?){{\/\1}}/;

const PARTIAL_RE = /{{>\s*([\w-]+)\s*}}/g;

const renderString = (tpl, ctx) => {
  // {{> name}} includes partials/name.html (resolved before anything else)
  let out = tpl.replace(PARTIAL_RE, (_, name) => readTemplate(path.join('partials', `${name}.html`)));
  // Resolve innermost blocks first (loop until no block remains)
  let match;
  while ((match = BLOCK_RE.exec(out))) {
    const [whole, kind, expr, body] = match;
    const value = lookup(ctx, expr);
    let replacement = '';
    if (kind === 'if') {
      replacement = truthy(value) ? renderString(body, ctx) : '';
    } else if (Array.isArray(value)) {
      replacement = value
        .map((item, index) => renderString(body, { ...ctx, this: item, '@index': index }))
        .join('');
    }
    out = out.slice(0, match.index) + replacement + out.slice(match.index + whole.length);
  }
  out = out.replace(/{{{\s*([\w.@]+)\s*}}}/g, (_, expr) => {
    const v = lookup(ctx, expr);
    return v === undefined || v === null ? '' : String(v);
  });
  out = out.replace(/{{\s*([\w.@]+)\s*}}/g, (_, expr) => {
    const v = lookup(ctx, expr);
    return v === undefined || v === null ? '' : escapeHtml(v);
  });
  return out;
};

const cache = new Map();
const readTemplate = (file) => {
  const full = path.join(__dirname, file);
  if (process.env.NODE_ENV === 'production' && cache.has(full)) return cache.get(full);
  const content = fs.readFileSync(full, 'utf8');
  cache.set(full, content);
  return content;
};

/** Renders `file` inside layout.html and returns { html, text }. */
const renderEmail = (file, data) => {
  const body = renderString(readTemplate(file), data);
  const html = renderString(readTemplate('layout.html'), { ...data, body });
  const text = body
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h[1-6]|li)>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { html, text };
};

module.exports = { renderEmail, renderString, escapeHtml };
