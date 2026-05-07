#!/usr/bin/env node
// Re-runnable setup wizard for Jerry Hub.
// Reads existing .env.local on startup and pre-fills defaults.
// Run: node scripts/setup.js

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const https = require('https');

const ENV_FILE = path.join(__dirname, '..', '.env.local');

// ── Helpers ──────────────────────────────────────────────────────────────────

function readExistingEnv() {
  if (!fs.existsSync(ENV_FILE)) return {};
  const lines = fs.readFileSync(ENV_FILE, 'utf8').split('\n');
  const env = {};
  for (const line of lines) {
    const m = line.match(/^([^#=]+)=(.*)$/);
    if (m) env[m[1].trim()] = m[2].trim().replace(/^"|"$/g, '');
  }
  return env;
}

function writeEnv(vars) {
  const existing = readExistingEnv();
  const merged = { ...existing, ...vars };
  const lines = Object.entries(merged)
    .filter(([, v]) => v !== '')
    .map(([k, v]) => `${k}=${v}`);
  fs.writeFileSync(ENV_FILE, lines.join('\n') + '\n');
}

function ask(rl, question, defaultValue) {
  return new Promise((resolve) => {
    const prompt = defaultValue ? `${question} [${defaultValue}]: ` : `${question}: `;
    rl.question(prompt, (answer) => {
      resolve(answer.trim() || defaultValue || '');
    });
  });
}

function askYN(rl, question, defaultValue = true) {
  return new Promise((resolve) => {
    const def = defaultValue ? 'Y/n' : 'y/N';
    rl.question(`${question} [${def}]: `, (answer) => {
      const a = answer.trim().toLowerCase();
      if (!a) resolve(defaultValue);
      else resolve(a === 'y' || a === 'yes');
    });
  });
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : require('http');
    mod.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch { resolve(null); }
      });
    }).on('error', reject);
  });
}

async function geocodeCity(city) {
  const encoded = encodeURIComponent(city);
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encoded}&count=1`;
  try {
    const data = await httpGet(url);
    if (data?.results?.[0]) {
      const r = data.results[0];
      return { lat: r.latitude, lon: r.longitude, name: r.name };
    }
  } catch {}
  return null;
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  const existing = readExistingEnv();
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

  console.log('\n🐾  Jerry Hub — Setup Wizard');
  console.log('────────────────────────────────');
  console.log('Values shown in [brackets] are your current settings.');
  console.log('Press Enter to keep them. Type a new value to change.\n');

  const vars = {};

  // ── Members ────────────────────────────────────────────────────────────────
  const memberCountStr = await ask(rl, 'How many household members? (1 or 2)', existing['NEXT_PUBLIC_OWNER_COUNT'] || '1');
  const memberCount = memberCountStr === '1' ? 1 : 2;
  vars['NEXT_PUBLIC_OWNER_COUNT'] = String(memberCount);

  // Fall back to parsing whitelist emails if individual ones weren't stored yet
  const whitelistEmails = (existing['NEXT_PUBLIC_WHITELIST_EMAILS'] || '').split(',').map(e => e.trim()).filter(Boolean);
  const email1Default = existing['_MEMBER_1_EMAIL'] || whitelistEmails[0] || '';
  const email2Default = existing['_MEMBER_2_EMAIL'] || whitelistEmails[1] || '';

  vars['NEXT_PUBLIC_OWNER_1_NAME'] = await ask(rl, 'Member 1 name', existing['NEXT_PUBLIC_OWNER_1_NAME']);
  const email1 = await ask(rl, 'Member 1 email (used to control who can log in)', email1Default);
  vars['_MEMBER_1_EMAIL'] = email1;

  if (memberCount === 2) {
    vars['NEXT_PUBLIC_OWNER_2_NAME'] = await ask(rl, 'Member 2 name', existing['NEXT_PUBLIC_OWNER_2_NAME']);
    const email2 = await ask(rl, 'Member 2 email (used to control who can log in)', email2Default);
    vars['_MEMBER_2_EMAIL'] = email2;
    vars['NEXT_PUBLIC_WHITELIST_EMAILS'] = [email1, email2].filter(Boolean).join(',');
  } else {
    vars['NEXT_PUBLIC_OWNER_2_NAME'] = '';
    vars['NEXT_PUBLIC_WHITELIST_EMAILS'] = email1;
  }

  // ── Features ───────────────────────────────────────────────────────────────
  console.log('\n── Features ──────────────────────────────────────');
  const jerryLog = await askYN(rl, 'Enable Jerry Log (pet activity tracker)?', existing['NEXT_PUBLIC_FEATURE_JERRY_LOG'] !== 'false');
  vars['NEXT_PUBLIC_FEATURE_JERRY_LOG'] = jerryLog ? 'true' : 'false';

  const askJerry = await askYN(rl, 'Enable Ask Jerry (AI assistant)?', existing['NEXT_PUBLIC_FEATURE_ASK_JERRY'] !== 'false');
  vars['NEXT_PUBLIC_FEATURE_ASK_JERRY'] = askJerry ? 'true' : 'false';

  const weather = await askYN(rl, 'Enable weather widget?', existing['NEXT_PUBLIC_FEATURE_WEATHER'] !== 'false');
  vars['NEXT_PUBLIC_FEATURE_WEATHER'] = weather ? 'true' : 'false';

  let askJerryLocalSearch = false;
  let askJerryPersonalContext = false;

  if (askJerry) {
    askJerryLocalSearch = await askYN(rl, 'Enable local search in Ask Jerry (Google Maps)?', existing['NEXT_PUBLIC_FEATURE_LOCAL_SEARCH'] !== 'false');
    vars['NEXT_PUBLIC_FEATURE_LOCAL_SEARCH'] = askJerryLocalSearch ? 'true' : 'false';

    askJerryPersonalContext = await askYN(rl, 'Enable personal context in Ask Jerry (reads a Google Sheet)?', existing['NEXT_PUBLIC_FEATURE_PERSONAL_CONTEXT'] !== 'false');
    vars['NEXT_PUBLIC_FEATURE_PERSONAL_CONTEXT'] = askJerryPersonalContext ? 'true' : 'false';
  }

  // ── Location ───────────────────────────────────────────────────────────────
  if (weather || askJerryLocalSearch) {
    console.log('\n── Location ──────────────────────────────────────');
    const city = await ask(rl, 'Your city or town name (used for weather & local search)', existing['NEXT_PUBLIC_LOCATION_CITY']);
    vars['NEXT_PUBLIC_LOCATION_CITY'] = city;

    if (city) {
      process.stdout.write(`  Geocoding "${city}"...`);
      const geo = await geocodeCity(city);
      if (geo) {
        console.log(` found: ${geo.lat}, ${geo.lon}`);
        const useGeo = await askYN(rl, `Use coordinates ${geo.lat}, ${geo.lon}?`, true);
        if (useGeo) {
          vars['NEXT_PUBLIC_LOCATION_LAT'] = String(geo.lat);
          vars['NEXT_PUBLIC_LOCATION_LON'] = String(geo.lon);
        }
      } else {
        console.log(' not found, enter manually.');
      }
    }

    if (!vars['NEXT_PUBLIC_LOCATION_LAT']) {
      vars['NEXT_PUBLIC_LOCATION_LAT'] = await ask(rl, 'Latitude', existing['NEXT_PUBLIC_LOCATION_LAT']);
      vars['NEXT_PUBLIC_LOCATION_LON'] = await ask(rl, 'Longitude', existing['NEXT_PUBLIC_LOCATION_LON']);
    }
  }

  // ── Jerry Log streak fallback ──────────────────────────────────────────────
  if (jerryLog) {
    const today = new Date().toISOString().split('T')[0];
    vars['NEXT_PUBLIC_STREAK_FALLBACK_DATE'] = await ask(
      rl,
      'Since you opted in to pet activity tracking — when was their last accident? (YYYY-MM-DD, or today if they\'ve never had one)',
      existing['NEXT_PUBLIC_STREAK_FALLBACK_DATE'] || today
    );
  }

  // ── Firebase ───────────────────────────────────────────────────────────────
  console.log('\n── Firebase Config ────────────────────────────────');

  const hasFirebase = !!existing['NEXT_PUBLIC_FIREBASE_API_KEY'];
  let skipFirebase = false;

  if (hasFirebase) {
    console.log(`  Already configured for project: ${existing['NEXT_PUBLIC_FIREBASE_PROJECT_ID']}`);
    const updateFirebase = await askYN(rl, 'Update Firebase config?', false);
    if (!updateFirebase) {
      skipFirebase = true;
      console.log('  Keeping existing Firebase config.');
    }
  }

  if (!skipFirebase) {
    console.log('Paste your Firebase config JSON from the Firebase Console');
    console.log('(Project Settings → Your apps → Web app → Config object)');
    console.log('Or press Enter to enter fields one by one.\n');

    const jsonPaste = await ask(rl, 'Paste config JSON (or Enter to skip)', '');
    if (jsonPaste) {
      try {
        const jsonStr = jsonPaste.replace(/^\s*const\s+\w+\s*=\s*/, '').replace(/;\s*$/, '');
        const config = JSON.parse(jsonStr);
        if (config.apiKey) vars['NEXT_PUBLIC_FIREBASE_API_KEY'] = config.apiKey;
        if (config.authDomain) vars['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'] = config.authDomain;
        if (config.projectId) vars['NEXT_PUBLIC_FIREBASE_PROJECT_ID'] = config.projectId;
        if (config.storageBucket) vars['NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'] = config.storageBucket;
        if (config.messagingSenderId) vars['NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'] = config.messagingSenderId;
        if (config.appId) vars['NEXT_PUBLIC_FIREBASE_APP_ID'] = config.appId;
        console.log('  ✓ Firebase config parsed successfully.');
      } catch {
        console.log('  Could not parse JSON — entering fields individually.');
      }
    }

    if (!vars['NEXT_PUBLIC_FIREBASE_API_KEY']) {
      vars['NEXT_PUBLIC_FIREBASE_API_KEY'] = await ask(rl, 'Firebase API Key', existing['NEXT_PUBLIC_FIREBASE_API_KEY']);
      vars['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN'] = await ask(rl, 'Firebase Auth Domain', existing['NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN']);
      vars['NEXT_PUBLIC_FIREBASE_PROJECT_ID'] = await ask(rl, 'Firebase Project ID', existing['NEXT_PUBLIC_FIREBASE_PROJECT_ID']);
      vars['NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET'] = await ask(rl, 'Firebase Storage Bucket', existing['NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET']);
      vars['NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID'] = await ask(rl, 'Firebase Messaging Sender ID', existing['NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID']);
      vars['NEXT_PUBLIC_FIREBASE_APP_ID'] = await ask(rl, 'Firebase App ID', existing['NEXT_PUBLIC_FIREBASE_APP_ID']);
    }
  }

  // ── Ask Jerry API keys ─────────────────────────────────────────────────────
  if (askJerry) {
    console.log('\n── Ask Jerry API Keys ─────────────────────────────');
    vars['GEMINI_API_KEY'] = await ask(rl, 'Gemini API Key', existing['GEMINI_API_KEY']);
  }

  if (askJerryPersonalContext) {
    console.log('\n── Personal Context (Google Sheets) ───────────────');
    vars['JERRY_SHEET_ID'] = await ask(rl, 'Google Sheet ID (from the sheet URL)', existing['JERRY_SHEET_ID']);
    console.log('\nPaste your Firebase service account JSON (one line), then press Enter.');
    console.log('(Firebase Console → Project Settings → Service accounts → Generate new key)');
    const saJson = await ask(rl, 'Service account JSON', existing['FIREBASE_SERVICE_ACCOUNT_JSON'] ? '(already set, press Enter to keep)' : '');
    if (saJson && saJson !== '(already set, press Enter to keep)') {
      vars['FIREBASE_SERVICE_ACCOUNT_JSON'] = saJson;
    }
  }

  // ── App URL ────────────────────────────────────────────────────────────────
  vars['NEXT_PUBLIC_APP_URL'] = await ask(rl, 'App URL (for local dev, use http://localhost:3000)', existing['NEXT_PUBLIC_APP_URL'] || 'http://localhost:3000');

  rl.close();

  writeEnv(vars);
  console.log('\n✅  .env.local written successfully.');
  console.log('\nNext steps:');
  console.log('  npm run dev          → start local dev server');
  console.log('  npm run build        → verify build before deploying');
  console.log('  vercel deploy        → deploy to Vercel\n');
}

main().catch((err) => {
  console.error('Setup failed:', err.message);
  process.exit(1);
});
