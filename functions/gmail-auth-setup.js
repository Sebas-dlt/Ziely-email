const { google } = require('googleapis');
const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');

// Load .env.local if it exists
try {
  const envPath = path.join(__dirname, '.env.local');
  if (fs.existsSync(envPath)) {
    const envConfig = require('dotenv').parse(fs.readFileSync(envPath));
    for (const k in envConfig) {
      process.env[k] = envConfig[k];
    }
  }
} catch (e) {
  // Ignore error
}

// ===== CONFIGURATION =====
// REPLACE THESE WITH YOUR REAL CREDENTIALS IF NOT IN .ENV
const CLIENT_ID = (process.env.GMAIL_CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.GMAIL_CLIENT_SECRET || '').trim();
const REDIRECT_URI = 'http://localhost:3000/oauth2callback';

console.log('\n--- Debug Credentials ---');
console.log('Client ID:', CLIENT_ID ? CLIENT_ID.substring(0, 10) + '...' : 'MISSING');
console.log('Client Secret:', CLIENT_SECRET ? 'PRESENT' : 'MISSING');
console.log('-------------------------\n');

if (!CLIENT_ID || !CLIENT_SECRET || CLIENT_ID.includes('YOUR_CLIENT_ID')) {
  console.error('❌ ERROR: Missing Credentials. Please edit this file or .env.local');
  process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(
  CLIENT_ID,
  CLIENT_SECRET,
  REDIRECT_URI
);

// Generate authorization URL
const authUrl = oauth2Client.generateAuthUrl({
  access_type: 'offline',
  scope: [
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.modify',
  ],
  prompt: 'consent',
});

console.log('🔐 Gmail OAuth2 Setup');
console.log('\n1. CLICK THIS URL TO AUTHORIZE:');
console.log(authUrl);
console.log('\n2. Waiting for callback on http://localhost:3000/oauth2callback ...');

const server = http.createServer(async (req, res) => {
  try {
    if (req.url.startsWith('/oauth2callback')) {
      const qs = url.parse(req.url, true).query;

      if (qs.error) {
        throw new Error(qs.error);
      }

      console.log('\n>> Received Callback with Code:', qs.code ? 'YES' : 'NO');

      // Re-instantiate to be absolutely sure
      const auth = new google.auth.OAuth2(
        CLIENT_ID,
        CLIENT_SECRET,
        REDIRECT_URI
      );

      const { tokens } = await auth.getToken(qs.code);

      console.log('\n✅ SUCCESSS! Here is your Refresh Token:');
      console.log('\n' + tokens.refresh_token + '\n');
      console.log('Add this to .env.local as GMAIL_REFRESH_TOKEN');

      res.end('Success! Check your terminal for the token.');

      server.close();
      process.exit(0);
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    res.end('Error: ' + error.message);
    server.close();
  }
});

server.listen(3000);
