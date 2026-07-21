# Chrome Web Store readiness

Status: **not ready and not submitted**.

The local prototype has a generated Manifest V3 package, local icons, strict CSP, narrow permissions, automated simulator coverage, privacy documentation, and deterministic packaging. Those engineering foundations do not make it publishable.

Publication blockers:

- no written Rightmove permission or legal clearance;
- the Rightmove adapter is intentionally a companion-only prototype;
- final Chrome Web Store policy, single-purpose, privacy disclosure, data-use certification, and permission review have not been completed;
- final support contact, listing copy, screenshots, accessibility review, and release signing/reproducibility process are not supplied;
- a release decision is still needed on whether to omit Rightmove entirely and ship only approved/owned adapters;
- production Supabase availability, quotas, abuse controls, and end-user support need operational review.

Do not upload the local ZIP. A future store candidate should start with a clean release branch, disable every unapproved adapter, repeat terms/security/privacy review, run the complete command set, review the archive manually, and document permission evidence. The local `VITE_RIGHTMOVE_PERMISSION_CLEARED` flag is never proof of permission.
