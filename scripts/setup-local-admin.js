#!/usr/bin/env node
// Creates a password-protected, loopback-only development owner account.
// Production always uses verified Supabase identities + ADMIN_EMAILS.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const root = path.resolve(__dirname,'..');
const envFile = path.join(root,'user-backend','.env');
let env = fs.existsSync(envFile) ? fs.readFileSync(envFile,'utf8') : '';
if (/^LOCAL_ADMIN_PASSWORD_HASH=.+$/m.test(env)) {
  console.log('Local admin is already configured. Existing credentials were preserved.');
  process.exit(0);
}
const password = crypto.randomBytes(15).toString('base64url');
const salt = crypto.randomBytes(16).toString('hex');
const hash = crypto.scryptSync(password,salt,64).toString('hex');
const values = { HOST:'127.0.0.1',PORT:'5001',CORS_ORIGINS:'http://localhost:3000,http://127.0.0.1:3000,http://localhost:3001',LOCAL_ADMIN_ENABLED:'true',LOCAL_ADMIN_USERNAME:'admin',LOCAL_ADMIN_PASSWORD_HASH:`${salt}:${hash}` };
for (const [key,value] of Object.entries(values)) {
  const pattern = new RegExp(`^${key}=.*$`,'m');
  env = pattern.test(env) ? env.replace(pattern,`${key}=${value}`) : `${env.trimEnd()}\n${key}=${value}\n`;
}
fs.writeFileSync(envFile,env,{ mode:0o600 }); fs.chmodSync(envFile,0o600);
fs.writeFileSync(path.join(root,'.local-admin-access.txt'),`Mystic Falls Cakery — Local admin access\n\nURL: http://localhost:3000/admin\nUsername: admin\nPassword: ${password}\n\nThis account works only on this computer in development.\nSession lifetime: 8 hours; restart of the backend signs out local sessions.\nKeep this file private. It is excluded from Git.\n`,{ mode:0o600 });
console.log('Local admin configured. Credentials saved to .local-admin-access.txt (not printed or committed).');
