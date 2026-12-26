// Eenmalig uitvoeren om het GOOGLE_DRIVE_REFRESH_TOKEN te krijgen.
//   node scripts/drive-auth.mjs <client-id> <client-secret>
// Voeg in Google Cloud bij je OAuth-client (type "Web application") deze redirect-URI toe:
//   http://localhost:53682/callback
import http from 'node:http';

import { readFileSync } from 'node:fs';

function fromEnvFile(name) {
  try {
    const line = readFileSync('.env.local', 'utf8').split(/\r?\n/).find((l) => l.startsWith(`${name}=`));
    return line?.slice(name.length + 1).trim().replace(/^["']|["']$/g, '');
  } catch {
    return undefined;
  }
}

const [argId, argSecret] = process.argv.slice(2);
const clientId = argId || fromEnvFile('GOOGLE_DRIVE_CLIENT_ID');
const clientSecret = argSecret || fromEnvFile('GOOGLE_DRIVE_CLIENT_SECRET');
if (!clientId || !clientSecret) {
  console.error('Zet GOOGLE_DRIVE_CLIENT_ID en GOOGLE_DRIVE_CLIENT_SECRET in .env.local, of gebruik: node scripts/drive-auth.mjs <client-id> <client-secret>');
  process.exit(1);
}
const redirect = 'http://localhost:53682/callback';
const authUrl =
  'https://accounts.google.com/o/oauth2/v2/auth?' +
  new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirect,
    response_type: 'code',
    scope: 'https://www.googleapis.com/auth/drive',
    access_type: 'offline',
    prompt: 'consent',
  });

console.log('\nOpen deze link in je browser en geef toestemming:\n\n' + authUrl + '\n');

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, redirect);
  if (url.pathname !== '/callback') return res.end();
  const code = url.searchParams.get('code');
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code: code ?? '',
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirect,
      grant_type: 'authorization_code',
    }),
  });
  const data = await tokenRes.json();
  res.end(data.refresh_token ? 'Gelukt, je kan dit venster sluiten.' : 'Mislukt, zie terminal.');
  if (data.refresh_token) console.log('GOOGLE_DRIVE_REFRESH_TOKEN=' + data.refresh_token);
  else console.error('Geen refresh token ontvangen:', data);
  server.close();
});
server.listen(53682);
