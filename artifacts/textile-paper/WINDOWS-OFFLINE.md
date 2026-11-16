# Windows offline installer

Target: 64-bit Windows 10/11. No hosting subscription, browser, Node.js installation,
or internet connection is required to install and run the packaged app.

## What this release does

- Preserves the uploaded paper editor, calculations, sales tools and exports.
- Stores paper/editor settings in the desktop app's local browser storage.
- Stores original design attachments in IndexedDB on this computer.
- Uses a named local profile, not an online login or password-protected account.
- Allows local image preview and downloading saved original attachments.

There is no server synchronization, cloud backup, or online account authentication
in this offline release. Browser data from a previously hosted site is NOT
automatically imported. A local profile does not isolate files between people
using the same Windows account. Use separate Windows accounts for that.

## Installing

Run `Textile-Paper-Builder-Setup-1.0.0-x64.exe`, choose the installation folder,
and finish the wizard. Open the desktop or Start menu shortcut.

The installer is unsigned. Windows may show an unknown-publisher warning; this is
not a signed or reputation-verified release. Verify the published SHA-256 checksum
before running the file.

## Data and uninstalling

The default application data folder is `%APPDATA%\Textile Paper Builder`.
Close the app completely before copying that entire folder as a manual backup.
Restore a full backup only while the app is closed, and keep a copy of the
existing folder first. Deleting this folder can permanently delete local work.
Uninstall removes program files and shortcuts but deliberately leaves user data.

## Rebuilding

At the workspace root install dependencies with pnpm. Build with:

    pnpm --filter @workspace/textile-paper run desktop:installer

`makensis` must be available on PATH (NSIS on Windows/Linux). The app is packaged
by electron-builder; NSIS then compiles the offline installer without Wine.
Output is in `generated-artifacts/windows-installer`, excluded from Git.

## Verification limits

Type checking and production renderer build can run on Linux. Browser tests of
the desktop-mode renderer do not prove actual Windows installation, uninstall,
or native printing behavior. A real Windows smoke test is still required before
calling this release Windows-tested.
