# 2FA + Token Demo

Minimal self-contained demo showing TOTP-based two-factor authentication and JWT token generation/validation.

## What's inside

- **TOTP 2FA setup** — generates a secret, displays a QR code scannable by any authenticator app
- **2FA verification** — validates a 6-digit TOTP code and issues a signed JWT
- **Protected route** — demonstrates Bearer token auth
- **Token inspection** — decodes and displays JWT header + payload

## Quick start

```bash
npm install
npm start
```

Open [http://localhost:3000](http://localhost:3000) and follow the 4-step flow.

## Flow

1. Register a username → get a TOTP secret + QR code
2. Scan QR with Google Authenticator / Authy / 1Password
3. Enter the 6-digit code → receive a JWT
4. Use the JWT to hit a protected endpoint, or inspect it

## API endpoints

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/register` | Create user, returns TOTP secret + QR |
| POST | `/api/verify` | Verify TOTP code, returns JWT |
| GET | `/api/protected` | Requires `Bearer <jwt>` header |
| POST | `/api/decode-token` | Decode a JWT for inspection |

## Running with Checkly

This repo uses a Checkly [**private location**](https://www.checklyhq.com/docs/platform/private-locations/overview/) called `demo` to run tests against the locally running server. Since the app runs on `localhost`, the private location agent (a Docker container) reaches it via `host.docker.internal`.

1. Make sure your `demo` private location agent is running locally
2. Start the server: `npm start`
3. Run the checks:

```bash
npx checkly test --private-location demo
```

To deploy the checks to Checkly:

```bash
npx checkly deploy
```

## Tech

- Express
- `otplib` for TOTP
- `jsonwebtoken` for JWT
- `qrcode` for QR generation
- Checkly with `demo` private location for testing
- No database — everything is in-memory
