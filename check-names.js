/* check-names.js: dev-only guard (node check-names.js). Fails when a name is declared twice at the top level of one
   os-*.js file (function + var, or two functions), or when a protected helper such as num is redeclared elsewhere. */
const fs = require('fs');
const files = fs.readdirSync('.').filter(f => /^os-(?!lang-).*\.js$/.test(f));
const PROTECTED = { num: ['os-core.js', 'os-i18n.js'] };   /* helper name -> files allowed to declare it (each in its own scope) */
let bad = 0;
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8').split('\n'), seen = {};
  let dup = 0;
  src.forEach((line, i) => {
    if (/^\(function \(/.test(line)) { for (const k in seen) delete seen[k]; }   /* a new IIFE is a new scope */
    const m = /^  (?:function\s+([A-Za-z_$][\w$]*)\s*\(|(?:var|let|const)\s+([A-Za-z_$][\w$]*)\b)/.exec(line);
    if (!m) return;
    const name = m[1] || m[2], kind = m[1] ? 'function' : 'var';
    if (seen[name] && !(seen[name].kind === 'var' && kind === 'var' && false)) { bad++; console.log('FAIL ' + f + ':' + (i + 1) + ' "' + name + '" already declared at line ' + seen[name].line + ' (' + seen[name].kind + ' / ' + kind + ')'); }
    else seen[name] = { line: i + 1, kind };
    if (PROTECTED[name] && PROTECTED[name].indexOf(f) < 0) { bad++; console.log('FAIL ' + f + ':' + (i + 1) + ' redeclares protected helper "' + name + '"'); }
  });
}
if (!/function num\(/.test(fs.readFileSync('os-core.js', 'utf8'))) { bad++; console.log('FAIL os-core.js lost function num()'); }
console.log(bad ? 'FAILED: ' + bad : 'OK: ' + files.length + ' files, no conflicting names');
process.exit(bad ? 1 : 0);
