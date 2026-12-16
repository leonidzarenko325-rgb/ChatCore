# Optional email verification

This build allows registration and sign-in without verifying the email address.

## Worker changes
- Registration no longer requires an email provider.
- If an email provider is configured, a verification code is sent best-effort. Delivery failure does not roll back account creation.
- Registration creates a session and returns access/refresh tokens.
- Login no longer rejects users whose `email_verified_at` is NULL.
- Existing verify/resend endpoints remain available.

## Deploy
1. Deploy the included `worker.js` to the existing ChatCore Worker.
2. Keep the existing D1 binding, JWT secret, and other Worker settings unchanged.
3. The Windows client in this source archive expects the updated Worker response contract.

## Security note
An unverified email is not proof of ownership. Password recovery must continue to require a verified address or another secure recovery factor. Add rate limiting / abuse controls to registration before public launch.
