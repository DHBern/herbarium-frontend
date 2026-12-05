import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

let server;
let detectJxlSupport;
let enableJxlTiles;

before(async () => {
	server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
	({ detectJxlSupport, enableJxlTiles } = await server.ssrLoadModule('/src/lib/iiif-jxl.ts'));
});

after(async () => {
	await server?.close();
});

test('JXL detection resolves on image load, error, or timeout', async () => {
	const oldImage = globalThis.Image;
	const oldWindow = globalThis.window;
	let image;
	let timeout;
	let cleared;
	globalThis.Image = class {
		constructor() {
			image = {};
			return image;
		}
	};
	globalThis.window = {
		setTimeout(callback, delay) {
			assert.equal(delay, 1500);
			timeout = callback;
			return 1;
		},
		clearTimeout(id) {
			assert.equal(id, 1);
			cleared = true;
		}
	};
	try {
		for (const [event, expected] of [
			['load', true],
			['error', false],
			['timeout', false]
		]) {
			cleared = false;
			const result = detectJxlSupport();
			assert.match(image.src, /^data:image\/jxl;base64,/);
			if (event === 'timeout') timeout();
			else image[`on${event}`]();
			assert.equal(await result, expected);
			assert.equal(cleared, true);
			assert.equal(image.onload, null);
			assert.equal(image.onerror, null);
		}
	} finally {
		if (oldImage === undefined) delete globalThis.Image;
		else globalThis.Image = oldImage;
		if (oldWindow === undefined) delete globalThis.window;
		else globalThis.window = oldWindow;
	}
});

test('JXL tile patch preserves URL generation and handles repeated and sequential opens', () => {
	const callback = () => 'deferred.jpg';
	const first = {
		prefix: 'https://example.test',
		getTileUrl(level, x, y) {
			if (level === 0) return callback;
			return `${this.prefix}/${level}/${x}/${y}.${level === 1 ? 'jpg' : 'png'}`;
		}
	};
	const second = { getTileUrl: () => 'https://example.test/second.jpg' };
	const items = [{ source: first }];
	const viewer = {
		world: { getItemCount: () => items.length, getItemAt: (i) => items[i] }
	};
	enableJxlTiles(viewer);
	const patched = first.getTileUrl;
	enableJxlTiles(viewer);
	assert.equal(first.getTileUrl, patched);
	assert.equal(first.getTileUrl(1, 2, 3), 'https://example.test/1/2/3.jxl');
	assert.equal(first.getTileUrl(2, 2, 3), 'https://example.test/2/2/3.png');
	assert.equal(first.getTileUrl(0, 0, 0), callback);
	items[0] = { source: second };
	enableJxlTiles(viewer);
	assert.equal(second.getTileUrl(), 'https://example.test/second.jxl');
});
