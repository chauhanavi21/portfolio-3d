import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sirv from 'sirv';

export async function startPreview({ host = '127.0.0.1', port = 4173 } = {}) {
  const serve = sirv(fileURLToPath(new URL('../dist/', import.meta.url)));
  const server = createServer((request, response) => {
    serve(request, response, () => response.writeHead(404).end());
  });
  await new Promise((started, failed) => {
    server.once('error', failed);
    server.listen(port, host, () => {
      server.off('error', failed);
      started();
    });
  });
  return server;
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) {
  const { values } = parseArgs({
    options: {
      host: { type: 'string', default: '127.0.0.1' },
      port: { type: 'string', default: '4173' },
    },
  });
  const server = await startPreview({ host: values.host, port: Number(values.port) });
  console.log(`Portfolio preview at http://${values.host}:${server.address().port}`);
}
