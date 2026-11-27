---
name: Windows offline packaging
description: Installed-desktop product direction, development-preview distinction and Windows packaging constraints
---

The user says the installed software is the main product, with a working style
like Filmora, and explicitly says the project is currently in development mode.

**Why:** The user asked that this distinction be remembered while discussing
Loom Shed synchronization between computers.

**How to apply:** Keep the installed-desktop workflow as the product target.
Do not treat the development web preview as a decision to make the product
browser-only, or claim a preview change has already updated an installed setup.

The user chose Windows 10 and 11 for the offline installable edition rather than Windows 7/8 compatibility.

**Why:** The older Electron runtime required for Windows 7/8 no longer receives security updates; the user selected the modern option when asked.

**How to apply:** Target modern Windows; do not add a legacy runtime unless the user changes that choice.

The user requested a new online installer for current work rather than reusing
an old offline build, and chose Windows 10/11 after discussing Windows 7/8.
Keep online and offline editions separate so existing local work is not lost.

**Why:** The user intends to distribute ongoing online updates, while older
installations may contain unsynced papers that must remain recoverable.

**How to apply:** Distinguish web-content updates from native runtime updates.
An online edition requires connectivity; do not describe it as offline-capable,
or claim that signing in automatically imports another edition's local data.

On this Linux host, the Nix Wine package's default `wine` launcher is a 32-bit ELF that fails with `ENOEXEC`, although `wine64` starts. Stock electron-builder NSIS packaging invokes Wine to extract its uninstaller. Compile the installer directly with native NSIS instead; its uninstaller can be written at install time without executing a Windows program during the Linux build.

**Why:** Normal cross-packaging failed first due to missing Wine and then because this host cannot execute the 32-bit launcher. Installing Wine alone did not solve it.

**How to apply:** Keep cross-builds free of Windows-executable execution, and never equate a Linux-generated installer with a tested Windows installation.

Deliver installers through durable storage and verify the full downloaded bytes
against the release checksum. A development preview link is not a permanent
release link, and an HTTP 200 from a website can be its HTML fallback, not an EXE.

**Why:** The earlier installer delivery used a preview download and the matching
published path returned HTML instead of the installer. Repackaging alone also
does not repair missing paper synchronization or provide offline-first behavior.

**How to apply:** Check MIME type, byte count and checksum before sharing.
Label expiring download links and state separately which Windows, offline and
multi-PC flows were actually exercised.
