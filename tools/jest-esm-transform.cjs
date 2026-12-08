const { transformSync } = require('esbuild')
module.exports = { process(source, filename) { return { code: transformSync(source, { loader: 'js', format: 'cjs', target: 'es2022', sourcefile: filename }).code } } }
