/**
 * The sample folder the demo searches. These are plain { path, text } documents —
 * the same shape findmcp's buildCorpus produces from real files on disk — so the
 * demo can run the real ranking engine without a file system. HTML entries are
 * stored as their readable text, exactly as readText would reduce them.
 */
export const SAMPLE = [
  {
    path: "README.md",
    text:
      "# Orchard\n\nOrchard is a small e-commerce starter kit. It handles the storefront, a cart, checkout and a lightweight admin.\n\n## Getting started\n\nInstall the dependencies and run the dev server. Configuration lives in config/, and secrets are read from environment variables — never commit them.\n\n## Deployment\n\nThe site builds to a static bundle and deploys to Cloudflare Pages. See docs/deploy.md.",
  },
  {
    path: "docs/refunds.md",
    text:
      "# Refund policy\n\nCustomers may request a refund within thirty days of delivery. A refund is issued to the original payment method and usually clears in five to ten business days.\n\nItems marked final sale cannot be refunded. Digital goods are refundable only if they have not been downloaded.\n\nTo start a refund, open the order in the admin and choose Refund, or email support with the order number.",
  },
  {
    path: "docs/shipping.md",
    text:
      "# Shipping\n\nOrders placed before 2pm ship the same business day. Standard delivery takes three to five days; express takes one to two.\n\nWe ship worldwide. International orders may be held by customs, which is outside our control. Tracking is emailed as soon as the label is printed.",
  },
  {
    path: "docs/deploy.md",
    text:
      "# Deploying Orchard\n\nThe build command produces a static bundle in dist/. Push to the main branch and Cloudflare Pages builds and deploys automatically.\n\nEnvironment variables are set in the Pages dashboard. The STRIPE_SECRET_KEY must be present for checkout to work. Redirect rules live in a _redirects file.",
  },
  {
    path: "src/auth.js",
    text:
      "// Session handling and sign-in.\nimport { verifyPassword } from './crypto.js';\n\nexport async function login(email, password) {\n  const user = await findUser(email);\n  if (!user) throw new Error('No account for that email');\n  const ok = await verifyPassword(password, user.hash);\n  if (!ok) throw new Error('Wrong password');\n  return createSession(user.id);\n}\n\nexport function logout(sessionId) {\n  return destroySession(sessionId);\n}",
  },
  {
    path: "src/logger.js",
    text:
      "// A tiny structured logger. Levels: debug, info, warn, error.\nconst LEVELS = { debug: 10, info: 20, warn: 30, error: 40 };\n\nexport function createLogger(min = 'info') {\n  const floor = LEVELS[min] ?? 20;\n  const emit = (level) => (msg, data) => {\n    if (LEVELS[level] < floor) return;\n    console.log(JSON.stringify({ level, msg, ...data, time: Date.now() }));\n  };\n  return { debug: emit('debug'), info: emit('info'), warn: emit('warn'), error: emit('error') };\n}",
  },
  {
    path: "src/checkout.js",
    text:
      "// Checkout: turn a cart into a paid order via Stripe.\nimport Stripe from 'stripe';\nconst stripe = new Stripe(process.env.STRIPE_SECRET_KEY);\n\nexport async function pay(cart, token) {\n  const amount = cart.items.reduce((n, it) => n + it.price * it.qty, 0);\n  const charge = await stripe.charges.create({ amount, currency: 'usd', source: token });\n  return recordOrder(cart, charge.id);\n}",
  },
  {
    path: "notes/standup.md",
    text:
      "# Standup notes\n\n- The refund flow is done; QA is testing edge cases around partial refunds.\n- Shipping estimates are sometimes wrong for international orders — needs a fix.\n- Logging is noisy in production; raise the default level to warn before launch.\n- Checkout occasionally times out under load; investigate the Stripe retry logic.",
  },
  {
    path: "CHANGELOG.md",
    text:
      "# Changelog\n\n## 0.4.0\n- Add a refund button to the admin order view.\n- Worldwide shipping with per-region rates.\n\n## 0.3.0\n- Structured JSON logging.\n- Move checkout to Stripe payment intents.\n\n## 0.2.0\n- Cart persistence across sessions.",
  },
  {
    path: "index.html",
    // Stored as readText would reduce it: readable words only, no tags.
    text: "Orchard\nFresh goods, shipped fast.\nShop the store\nFree worldwide shipping over fifty dollars. Thirty-day refunds, no questions asked.",
  },
];
