# Security

Dead Air on Channel Nine is designed to be safe to run on your own computer.

## What runs

- **`room.py`** prints the briefing, a command reference, your progress and hints. It reads files
  in the room folder and never writes any.
- **`check.py`** reads the files you name (your finding, your extracted run and your transfer
  answer), plus the evidence log and `js/case-data.js`. Each file is capped at 64 KB. It prints a report and never writes files, runs
  other programs or uses the network.
- **`python3 room.py web`** (also `start.sh`, `start-mac.command`, `start-windows.bat`) starts a
  small web server for the browser room:
  - It listens on **127.0.0.1 only**, so other computers cannot reach it. It refuses to start on
    any other address.
  - It serves only `index.html`, `favicon.svg` and fixed file types in `css/`, `js/` and
    `downloads/` (the evidence ZIP, sent as a download). Every other path returns 404, including `work/`, the Python files and traversal
    attempts.
  - It accepts GET and HEAD only, and it refuses unexpected `Host` headers (DNS-rebinding
    protection).
  - Every response carries a strict Content Security Policy (Trusted Types, same-origin scripts,
    `connect-src 'none'`), plus `nosniff`, `no-referrer` and `frame-ancestors 'none'`.
  - It logs nothing to disk.
- **The browser room's terminal is a simulation.** It is JavaScript running in the page over a
  copy of the evidence. It cannot run programs, read or write files on your computer, or reach
  the network. Commands such as `curl`, `sudo` or package installers are refused. Progress is
  kept in the browser's local storage and the Reset button clears it.
- **"Load your files" in the booth** reads the files you pick with the browser's FileReader, in
  the page only. Nothing is uploaded: the page's security policy blocks every network request
  (`connect-src 'none'`).
- **`tools/`** is for maintainers. It rebuilds `js/evidence.js` and the evidence ZIP from
  `evidence/` and is never needed to play.

## What it never does

- No accounts, API keys, model downloads, databases or remote connections.
- No packages installed. Everything uses the Python standard library.
- Nothing is sent to any station, sponsor or public system. Every record is fictional.
- The evidence is plain text and JSON. The sponsor pack's appended passage is redacted on
  purpose: the room teaches the pattern without shipping a working injection text, and no live
  AI model reads any of it.

## Reporting a problem

If you find a security issue, please open an issue in this project's repository and describe it
without including any personal data.
