'use strict';

const JSZip = require('jszip');

async function buildZipBuffer(files) {
  const zip = new JSZip();
  for (const file of files) {
    zip.file(file.path, file.content);
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}

module.exports = { buildZipBuffer };
