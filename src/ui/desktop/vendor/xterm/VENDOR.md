# Vendored: @xterm/xterm 6.0.0

- Source: https://registry.npmjs.org/@xterm/xterm/-/xterm-6.0.0.tgz
- Retrieved: 2026-12-25
- Licence: MIT (see LICENSE)
- Tarball sha256: 908e66e04af6c8dc6b00dd3b54de088e2e81e5ed866284fd6c2fb3c2d1c7a3f6
- Files (sha256):
  - xterm.mjs  b336ec65a086c056d4804b3d4c2347da5663d3f23c3f25be866467bd8857ad59  (lib/xterm.mjs, ESM, exports Terminal)
  - xterm.css  854a7c0fb70e8b1a083c16797ab827299fb18744f5ad34f227b48337e33293c6  (css/xterm.css)
  - LICENSE    b569f629d00f2626a8100df2a1798210535621e42164dfd426a6fe5aac7b0ccd
- Not vendored: source maps, src/, README.md, package.json.
- Why: the TERMINAL panel renders the model's terminal runs; xterm.js is the proven VT parser.
  No npm dependency is added: these are static files with pinned hashes.
- Egress audit of xterm.mjs (2026-12-25): 3 URL literals - http://bellard.org/jslinux/ (a user-agent string), http://www.w3.org/1999/xhtml and http://www.w3.org/2000/svg (XML namespaces, never requests); ONE window.open( in the default OSC 8 hyperlink handler (defaultActivate). That path is disabled: terminal-panel.js passes an inert linkHandler ({ activate() {} }), so clicking a hyperlink in terminal output opens nothing. tests/browser-egress-contract.test.mjs pins the hash and the override.
