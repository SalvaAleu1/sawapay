# SawaPay Phases 4–6 — identity, onboarding and compliance

## Phase 4 — Authentication & Security

Implemented:
- DB-backed revocable user sessions.
- Separate short-lived MFA challenge cookie; password success does not create a full session when MFA is enabled.
- RFC 6238-compatible TOTP authenticator support.
- AES-256-GCM encryption for stored MFA secrets.
- Login throttling: five failed attempts triggers a 15-minute account login lock.
- Security-event recording for failed/successful login and MFA events.
- One-time, hashed email-verification and password-reset tokens with expiry and single-use semantics.
- Password reset revokes every active user session.
- Email verification lifecycle.
- Admin/support-mediated transaction PIN reset; users cannot self-reset an existing PIN.
- PIN reset clears the PIN and revokes sessions so identity must be re-established before a replacement PIN is created.

Password reset and email verification intentionally expose debug links only outside production. Production message delivery will be connected through the notifications provider phase; token security is already production-shaped.

## Phase 5 — Personal & Business Onboarding

New users no longer receive permanent payment identifiers at registration.

Personal:
1. register profile;
2. verify email;
3. submit KYC;
4. compliance approval atomically allocates the next `SP...` number;
5. account becomes ACTIVE only when both email and KYC requirements are satisfied.

Business:
1. register owner and legal business profile;
2. verify email;
3. submit legal entity, registration, industry and representative/ownership data;
4. compliance approval atomically allocates the next `SPM...` merchant code;
5. merchant acceptance remains disabled until KYB is approved.

Existing identifiers are preserved for backward compatibility.

## Phase 6 — KYC / KYB / Compliance Foundation

Implemented:
- provider-neutral identity-verification interface;
- manual sandbox provider;
- reserved provider enum paths for Smile ID and Sumsub;
- personal KYC provider references and risk level;
- dedicated KYB submissions rather than overloading personal KYC;
- business representative/beneficial-owner model;
- compliance cases for KYC/KYB and future AML, sanctions, PEP, fraud and account review;
- separate KYC and KYB admin review queues;
- provider/reference linkage between verification submissions and compliance cases;
- verified-only account/merchant identifier allocation;
- immutable audit events for review decisions.

External identity providers are not falsely simulated. If Smile ID or Sumsub is selected without a real adapter/credentials, the registry fails closed.

## Security invariants

- login password and transaction PIN remain separate credentials;
- stored MFA secrets are encrypted, never plaintext;
- reset/verification tokens are stored only as SHA-256 hashes;
- permanent payment identifiers are generated server-side using database-backed atomic sequences;
- business payment acceptance fails closed unless KYB is approved and a merchant code exists;
- RESTRICTED, SUSPENDED and CLOSED states cannot be silently reactivated by email verification;
- production KYC/KYB provider activation requires real credentials and later regulatory/provider onboarding.
