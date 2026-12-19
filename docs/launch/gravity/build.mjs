import fs from 'node:fs';
const model = fs.readFileSync('gravity.mjs','utf8').replace(/^export /gm,'');
const page = fs.readFileSync('lab.html','utf8').replace('// SOLVER', () => model);
fs.writeFileSync('Orbit.html',page);
console.log('Built Orbit.html');
