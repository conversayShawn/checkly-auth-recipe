const { test, expect } = require('@playwright/test');
const crypto = require('crypto');

const BASE_URL = 'http://host.docker.internal:3000' || 'http://localhost:3000';

// Generate a TOTP code using Node.js built-in crypto (no external deps)
function generateTOTP(base32Secret) {
  const base32Chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of base32Secret.toUpperCase()) {
    bits += base32Chars.indexOf(c).toString(2).padStart(5, '0');
  }
  const key = Buffer.from(
    bits.match(/.{8}/g).map((b) => parseInt(b, 2))
  );

  const time = Math.floor(Date.now() / 1000 / 30);
  const timeBuffer = Buffer.alloc(8);
  timeBuffer.writeUInt32BE(Math.floor(time / 0x100000000), 0);
  timeBuffer.writeUInt32BE(time & 0xffffffff, 4);

  const hmac = crypto.createHmac('sha1', key).update(timeBuffer).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const code =
    ((hmac[offset] & 0x7f) << 24 |
      hmac[offset + 1] << 16 |
      hmac[offset + 2] << 8 |
      hmac[offset + 3]) %
    1000000;

  return code.toString().padStart(6, '0');
}

test.describe('2FA + Token Demo', () => {
  const username = `user-${Date.now()}`;
  let secret;
  let jwtToken;

  test('Step 1: Register and get 2FA QR code', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.fill('#username', username);
    await page.click('button:has-text("Register")');

    const result = page.locator('#registerResult');
    await expect(result).toBeVisible();
    await expect(result).toContainText('Secret:');

    // Grab the secret so we can generate a TOTP code
    const secretText = await result.locator('.secret-display').textContent();
    expect(secretText).toBeTruthy();
    secret = secretText;

    // QR code image should be rendered
    const qrImage = page.locator('#qrCode img');
    await expect(qrImage).toBeVisible();
    await expect(qrImage).toHaveAttribute('src', /^data:image\/png;base64,/);
  });

  test('Step 2: Verify 2FA code and receive JWT', async ({ page }) => {
    await page.goto(BASE_URL);

    // Register first
    await page.fill('#username', username + '-verify');
    await page.click('button:has-text("Register")');
    const result = page.locator('#registerResult');
    await expect(result).toBeVisible();
    secret = await result.locator('.secret-display').textContent();

    // Generate a valid TOTP code from the secret
    const totpCode = generateTOTP(secret);

    await page.fill('#totpCode', totpCode);
    await page.click('button:has-text("Verify")');

    const verifyResult = page.locator('#verifyResult');
    await expect(verifyResult).toBeVisible();
    await expect(verifyResult).toContainText('2FA verified!');
    await expect(verifyResult).toContainText('JWT issued:');

    // Extract the JWT for later tests
    const pre = verifyResult.locator('pre');
    jwtToken = await pre.textContent();
    expect(jwtToken).toBeTruthy();
    expect(jwtToken.split('.')).toHaveLength(3); // JWTs have 3 parts
  });

  test('Step 3: Access protected route with JWT', async ({ page }) => {
    await page.goto(BASE_URL);

    // Full flow: register → verify → access protected
    await page.fill('#username', username + '-protected');
    await page.click('button:has-text("Register")');
    const regResult = page.locator('#registerResult');
    await expect(regResult).toBeVisible();
    secret = await regResult.locator('.secret-display').textContent();

    const totpCode = generateTOTP(secret);
    await page.fill('#totpCode', totpCode);
    await page.click('button:has-text("Verify")');
    await expect(page.locator('#verifyResult')).toContainText('2FA verified!');

    // Now hit the protected route
    await page.click('button:has-text("Call /api/protected")');

    const protectedResult = page.locator('#protectedResult');
    await expect(protectedResult).toBeVisible();
    await expect(protectedResult).toContainText('Access granted');
    await expect(protectedResult).toContainText(username + '-protected');
  });

  test('Step 4: Decode and inspect JWT token', async ({ page }) => {
    await page.goto(BASE_URL);

    // Full flow: register → verify → decode
    await page.fill('#username', username + '-decode');
    await page.click('button:has-text("Register")');
    const regResult = page.locator('#registerResult');
    await expect(regResult).toBeVisible();
    secret = await regResult.locator('.secret-display').textContent();

    const totpCode = generateTOTP(secret);
    await page.fill('#totpCode', totpCode);
    await page.click('button:has-text("Verify")');
    await expect(page.locator('#verifyResult')).toContainText('2FA verified!');

    // Decode the token
    await page.click('button:has-text("Decode Token")');

    const decodeResult = page.locator('#decodeResult');
    await expect(decodeResult).toBeVisible();
    await expect(decodeResult).toContainText('Header:');
    await expect(decodeResult).toContainText('"alg": "HS256"');
    await expect(decodeResult).toContainText('Payload:');
    await expect(decodeResult).toContainText('"twoFactorVerified": true');
    await expect(decodeResult).toContainText(username + '-decode');
  });

  test('Rejects invalid 2FA code', async ({ page }) => {
    await page.goto(BASE_URL);

    await page.fill('#username', username + '-invalid');
    await page.click('button:has-text("Register")');
    await expect(page.locator('#registerResult')).toBeVisible();

    // Enter a bogus code
    await page.fill('#totpCode', '000000');
    await page.click('button:has-text("Verify")');

    const verifyResult = page.locator('#verifyResult');
    await expect(verifyResult).toBeVisible();
    await expect(verifyResult).toContainText('Invalid 2FA code');
  });

  test('Rejects duplicate registration', async ({ page }) => {
    await page.goto(BASE_URL);
    const dupUser = username + '-dup';

    // Register once
    await page.fill('#username', dupUser);
    await page.click('button:has-text("Register")');
    await expect(page.locator('#registerResult')).toContainText('Secret:');

    // Try to register again with the same username
    await page.click('button:has-text("Register")');
    await expect(page.locator('#registerResult')).toContainText('User already exists');
  });
});
