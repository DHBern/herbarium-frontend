import type { TileSource, Viewer } from 'openseadragon';

const probeUrl = 'data:image/jxl;base64,/woAEBAUNwIIAgEAHABLEqVChSQM';
const patchedSources = new WeakSet<TileSource>();

export function detectJxlSupport(): Promise<boolean> {
	return new Promise((resolve) => {
		const image = new Image();
		let settled = false;
		const finish = (supported: boolean) => {
			if (settled) return;
			settled = true;
			window.clearTimeout(timeout);
			image.onload = null;
			image.onerror = null;
			resolve(supported);
		};
		const timeout = window.setTimeout(() => finish(false), 1500);
		image.onload = () => finish(true);
		image.onerror = () => finish(false);
		image.src = probeUrl;
	});
}

export function enableJxlTiles(viewer: Viewer): void {
	for (let i = 0; i < viewer.world.getItemCount(); i++) {
		const source = viewer.world.getItemAt(i).source;
		if (patchedSources.has(source)) continue;
		const originalGetTileUrl = source.getTileUrl;
		source.getTileUrl = function (level, x, y) {
			const url = originalGetTileUrl.call(this, level, x, y);
			return typeof url === 'string' ? url.replace(/\.jpg$/, '.jxl') : url;
		};
		patchedSources.add(source);
	}
}
