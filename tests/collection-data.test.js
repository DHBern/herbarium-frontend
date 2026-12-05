import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

let server;
let collectionData;

before(async () => {
	server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
	collectionData = await server.ssrLoadModule('/src/lib/collection-data.ts');
});

after(async () => {
	await server?.close();
});

test('numbered collections use the first image without changing unit IDs', async () => {
	for (const slug of ['timber', 'plant-galls', 'insect-feeding-traces']) {
		const collection = await collectionData.loadCollection(slug);
		const unit = collection.units.find((item) => item.Image === 'available');
		assert.ok(unit, `${slug} should have an available unit`);
		assert.equal(
			collectionData.unitImageId(unit, collection.structure),
			`${unit.Catalog_Number}_1`
		);
	}
});

test('ordinary units and display panels keep their existing image IDs', () => {
	const unit = { Catalog_Number: 'ordinary', Unit_Title: 'Ordinary' };
	assert.equal(collectionData.unitImageId(unit, { units: [] }), 'ordinary');
	assert.equal(
		collectionData.unitImageId(
			{ ...unit, Catalog_Number: '009b', 'Panel No': 9, 'Panel side': 'b' },
			{ units: [], numberedImages: true }
		),
		'demo_9b'
	);
});

test('timber featured image uses its first numbered image', async () => {
	const collection = await collectionData.loadCollection('timber');
	const collections = await collectionData.listCollections();
	assert.match(collection.featured, /BERN-B-00005032_1\.tif\/thumbnail\/medium\.webp$/);
	assert.equal(collections.find((item) => item.slug === 'timber').featured, collection.featured);
});
