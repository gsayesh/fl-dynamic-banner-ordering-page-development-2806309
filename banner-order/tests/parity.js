/**
 * Pricing parity test, part 2 of 2 (see run.sh).
 * Reads the JSON lines printed by parity.php and re-prices each case with the browser engine.
 * Any difference, even one cent, fails the run.
 */
'use strict';
const path = require('path');
const P = require(path.join(__dirname, '..', 'assets', 'bnr-pricing.js'));

let data = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => { data += chunk; });
process.stdin.on('end', () => {
  const lines = data.split('\n').filter(Boolean);
  let failures = 0;
  lines.forEach((line, i) => {
    const c = JSON.parse(line);
    const quote = JSON.stringify(P.quote(c.in));
    const check = JSON.stringify(P.check(c.cfg, c.sel));
    const money = P.money(c.quote.total_cents);
    if (quote !== JSON.stringify(c.quote) || check !== JSON.stringify(c.check) || money !== c.money) {
      failures++;
      if (failures <= 5) {
        console.error('MISMATCH in case ' + (i + 1) + '\n  input: ' + JSON.stringify(c.in) + '\n  php:   ' + JSON.stringify(c.quote) + ' ' + JSON.stringify(c.check) + ' ' + c.money + '\n  js:    ' + quote + ' ' + check + ' ' + money);
      }
    }
  });
  if (!lines.length) { console.error('No cases received. Run: php tests/parity.php 5000 | node tests/parity.js'); process.exit(2); }
  console.log(failures === 0
    ? 'OK - ' + lines.length + ' random banners priced identically by PHP and JavaScript.'
    : 'FAILED - ' + failures + ' of ' + lines.length + ' cases differ.');
  process.exit(failures === 0 ? 0 : 1);
});
