import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('../dist', import.meta.url));
const types = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript' };
const host = process.env.STRATA_HOST || '127.0.0.1';
const port = Number(process.env.STRATA_PORT || 4173);

createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://localhost');
    const pathname = decodeURIComponent(url.pathname);
    const path = resolve(dir, '.' + (pathname === '/' ? '/index.html' : pathname));
    const type = types[extname(path)];
    if (!path.startsWith(dir + sep) || !type) {
      response.writeHead(404).end();
      return;
    }
    const body = await readFile(path);
    response.writeHead(200, { 'Content-Type': type + '; charset=utf-8' }).end(body);
  } catch {
    response.writeHead(404).end();
  }
}).listen(port, host, () => console.log('StrataSketch listening on http://' + host + ':' + port));
