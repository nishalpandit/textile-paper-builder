# Online main accounts

Registration, email verification, sign-in and password recovery use managed
Clerk. Profile completion asks for a name once; a company is optional. Account
identity is online; production and development use separate account stores.
The same production account can be used on another computer.

## Local papers are not cloud storage

Papers are not synchronized or backed up by account registration. Web editor
storage is separated by account. Existing browser paper keys are retained. The
first eligible account can explicitly attach the legacy workspace, or choose a
new private local workspace without deleting old papers. This is local profile
separation, not encryption or protection against someone controlling the PC.

Windows uses a separate persistent Chromium partition per account. Its existing
default partition is retained and assigned only after explicit confirmation.
Never change the application data directory or clear it during updates.

## Windows integration and release prerequisite

The native launcher opens the system browser for `/desktop-connect`, using a
random state, an ephemeral loopback listener and an SHA-256 verifier challenge.
Only verified accounts can approve. The server signs a 90-second grant, and
only the native process holding the verifier can exchange it. Native credential
material is never sent to the editor renderer. Windows `safeStorage` encrypts
the saved device credential; plaintext fallback is not allowed.

Device credentials last at most 30 days and remain bound to the originating
Clerk session. Online revalidation rejects revoked sessions and locked/banned
users. After successful online verification, an encrypted offline lease permits
up to 7 days of local work, never beyond credential expiry. Offline access
cannot observe remote revocation until the next online check. Sign-out removes
only the saved native credential, not papers, profiles, or file blobs.

**This workspace does not yet have a published account-service origin. No new
Windows installer with online login has been produced or tested on Windows.**
The old installer is unchanged. Do not distribute a release pointing at a
development preview, and do not describe a Linux build as a tested Windows app.

After publishing and obtaining the actual permanent HTTPS origin, configure
`DESKTOP_ACCOUNT_URL` with the workspace environment-variable tooling and run
the existing `desktop:installer` command. The build validates the origin and
generates its non-secret `electron/online-config.json`. Keep it out of Git but
include it in the packaged app. Reuse the native NSIS path on this Linux host.

Before distributing, exercise first registration/verification, returning login,
browser consent, callback, cancellation/timeouts, app restart, offline lease,
logout and legacy-workspace assignment on Windows 10 and 11.
