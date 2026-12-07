import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 8765);

const mime = {
	'.html': 'text/html; charset=utf-8',
	'.js': 'text/javascript; charset=utf-8',
	'.mjs': 'text/javascript; charset=utf-8',
	'.css': 'text/css; charset=utf-8',
	'.json': 'application/json; charset=utf-8'
};

http.createServer((req, res) => {
	let urlPath = decodeURIComponent(req.url.split('?')[0]);
	let filePath = path.join(root, urlPath === '/' ? '/verify/pages/kb.html' : urlPath);
	if (!filePath.startsWith(root)) {
		res.writeHead(403);
		res.end('forbidden');
		return;
	}
	fs.readFile(filePath, (err, data) => {
		if (err) {
			res.writeHead(404);
			res.end('not found: ' + urlPath);
			return;
		}
		res.writeHead(200, { 'Content-Type': mime[path.extname(filePath)] || 'application/octet-stream' });
		res.end(data);
	});
}).listen(port, '127.0.0.1', () => {
	console.log('serving ' + root + ' on http://127.0.0.1:' + port);
});
