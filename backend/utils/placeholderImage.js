const sharp = require('sharp');

// Muted tints from the storefront's Waypoint palette (bone / teal / warm neutrals)
const PALETTE = [
  { bg: '#e9e4d6', shape: '#d8d0bb' },
  { bg: '#dbe8e4', shape: '#bfd6d0' },
  { bg: '#eadfd4', shape: '#dbc9b8' },
  { bg: '#dfe3ea', shape: '#c8cfdb' },
  { bg: '#ece2e6', shape: '#dcc9d1' },
  { bg: '#e4e8d3', shape: '#cfd6b6' },
];

const escapeXml = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * A clean, deliberate placeholder for seeded products (4:5, like the
 * storefront card) — clearly not a photo, so dev data never shows a
 * misleading picture (a road for a "Smart Watch"). Deterministic per seed.
 */
const renderPlaceholder = async ({ title, seed }) => {
  const { bg, shape } = PALETTE[hash(seed || title) % PALETTE.length];
  const initials = String(title).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1125" viewBox="0 0 900 1125">
    <rect width="900" height="1125" fill="${bg}"/>
    <circle cx="450" cy="562" r="230" fill="${shape}"/>
    <text x="450" y="620" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" font-size="190" font-weight="700" fill="#25241f" fill-opacity="0.7">${escapeXml(initials)}</text>
  </svg>`;
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer();
};

module.exports = { renderPlaceholder };
