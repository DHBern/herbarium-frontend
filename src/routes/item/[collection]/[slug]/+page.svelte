<script lang="ts">
	import ContentContainer from '#lib/components/ContentContainer.svelte';
	import { onMount } from 'svelte';
	import { asset, resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import type { AssetPath } from '$app/types';
	import { addFlagToCountry, setGenusAndSpeciesItalic } from '#lib/functions.js';
	import { detectJxlSupport, enableJxlTiles } from '#lib/iiif-jxl.js';
	import { resultNavigation } from '#lib/stores.svelte.js';
	import iiifLogo from '#lib/assets/IIIF-logo-colored-text.svg';
	import ItemList from '#lib/components/ItemList.svelte';
	import type { Viewer } from 'openseadragon';
	import type { PageProps } from './$types';
	let OpenSeadragon;
	let viewer: Viewer | undefined = $state();
	let manifestLinkEl: HTMLAnchorElement | undefined = $state();
	let downloadLinkEl: HTMLAnchorElement | undefined = $state();
	let { data, params }: PageProps = $props();
	let imageOpenFailed = $derived(!data.iiif);
	let downloadUrl = $derived(data.iiif?.[0] ? `${data.iiif[0]}/full/max/0/default.jpg` : undefined);

	let collection = $derived(params.collection);
	let isMain = $derived(collection === 'main');
	let slug = $derived(params.slug);
	let navActive = $derived(
		resultNavigation.collection === collection && resultNavigation.ids.length > 0
	);
	let currentIndex = $derived(navActive ? resultNavigation.ids.indexOf(slug) : -1);
	let prevSlug = $derived(currentIndex > 0 ? resultNavigation.ids[currentIndex - 1] : null);
	let nextSlug = $derived(
		currentIndex >= 0 && currentIndex < resultNavigation.ids.length - 1
			? resultNavigation.ids[currentIndex + 1]
			: null
	);

	let downloading = $state(false);

	// the IIIF server is cross-origin, so the `download` attribute alone is ignored by browsers;
	// fetch the image as a blob and download it from a same-origin object URL instead
	async function downloadImage(event: MouseEvent) {
		if (!downloadUrl) return;
		event.preventDefault();
		if (downloading) return;
		downloading = true;
		try {
			const response = await fetch(downloadUrl);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const objectUrl = URL.createObjectURL(await response.blob());
			const a = document.createElement('a');
			a.href = objectUrl;
			a.download = `${collection}-${slug}.jpg`;
			document.body.appendChild(a);
			a.click();
			a.remove();
			setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
		} catch {
			window.open(downloadUrl, '_blank', 'noopener');
		} finally {
			downloading = false;
		}
	}

	function goToItem(targetSlug: string) {
		goto(resolve('/item/[collection]/[slug]', { collection, slug: targetSlug }));
	}

	function handleKeydown(event: KeyboardEvent) {
		if (!navActive) return;
		const viewerElement = document.getElementById('viewer');
		if (viewerElement && document.activeElement && viewerElement.contains(document.activeElement)) {
			return;
		}
		if (event.key === 'ArrowLeft' && prevSlug) {
			event.preventDefault();
			goToItem(prevSlug);
		} else if (event.key === 'ArrowRight' && nextSlug) {
			event.preventDefault();
			goToItem(nextSlug);
		}
	}
	onMount(() => {
		let disposed = false;
		async function initializeViewer() {
			const [module, jxlSupported] = await Promise.all([
				import('openseadragon'),
				detectJxlSupport()
			]);
			if (disposed) return;
			OpenSeadragon = module.default;
			const initializedViewer = new OpenSeadragon.Viewer({
				id: 'viewer',
				// a directory prefix, not a single file, so it isn't part of the generated AssetPath union
				prefixUrl: asset('openseadragon-svg-icons/icons/' as AssetPath),
				showNavigator: true,
				navImages: {
					zoomIn: {
						REST: 'zoomin_rest.svg',
						GROUP: 'zoomin_grouphover.svg',
						HOVER: 'zoomin_hover.svg',
						DOWN: 'zoomin_pressed.svg'
					},
					next: {
						REST: 'next_rest.svg',
						GROUP: 'next_grouphover.svg',
						HOVER: 'next_hover.svg',
						DOWN: 'next_pressed.svg'
					},
					previous: {
						REST: 'previous_rest.svg',
						GROUP: 'previous_grouphover.svg',
						HOVER: 'previous_hover.svg',
						DOWN: 'previous_pressed.svg'
					},
					fullpage: {
						REST: 'fullpage_rest.svg',
						GROUP: 'fullpage_grouphover.svg',
						HOVER: 'fullpage_hover.svg',
						DOWN: 'fullpage_pressed.svg'
					},
					home: {
						REST: 'home_rest.svg',
						GROUP: 'home_grouphover.svg',
						HOVER: 'home_hover.svg',
						DOWN: 'home_pressed.svg'
					},
					zoomOut: {
						REST: 'zoomout_rest.svg',
						GROUP: 'zoomout_grouphover.svg',
						HOVER: 'zoomout_hover.svg',
						DOWN: 'zoomout_pressed.svg'
					},
					rotateleft: {
						REST: 'rotateleft_rest.svg',
						GROUP: 'rotateleft_grouphover.svg',
						HOVER: 'rotateleft_hover.svg',
						DOWN: 'rotateleft_pressed.svg'
					},
					rotateright: {
						REST: 'rotateright_rest.svg',
						GROUP: 'rotateright_grouphover.svg',
						HOVER: 'rotateright_hover.svg',
						DOWN: 'rotateright_pressed.svg'
					},
					flip: {
						REST: 'flip_rest.svg',
						GROUP: 'flip_grouphover.svg',
						HOVER: 'flip_hover.svg',
						DOWN: 'flip_pressed.svg'
					}
				},
				// always bind the prev/next controls; the effect below toggles the mode per item
				sequenceMode: true,
				crossOriginPolicy: 'Anonymous'
			});
			initializedViewer.addHandler('open-failed', () => {
				imageOpenFailed = true;
			});
			if (jxlSupported) {
				initializedViewer.addHandler('open', () => enableJxlTiles(initializedViewer));
			}
			for (const el of [downloadLinkEl, manifestLinkEl]) {
				if (!el) continue;
				initializedViewer.addControl(el, { anchor: OpenSeadragon.ControlAnchor.TOP_LEFT });
				el.style.display = 'block';
			}
			viewer = initializedViewer;
		}
		void initializeViewer();
		return () => {
			disposed = true;
			viewer?.destroy();
		};
	});

	$effect(() => {
		if (viewer && data.iiif) {
			// not exposed in OSD's type declarations
			const v = viewer as Viewer & { sequenceMode: boolean; pagingControl?: HTMLElement };
			const multiple = data.iiif.length > 1;
			v.sequenceMode = multiple;
			if (v.pagingControl) v.pagingControl.style.display = multiple ? '' : 'none';
			v.open(data.iiif, 0);
		}
	});
</script>

<svelte:head><link rel="preconnect" href="https://iiif.ub.unibe.ch" /></svelte:head>
<svelte:window onkeydown={handleKeydown} />

<ContentContainer>
	<div class="grid md:grid-cols-2 md:grid-rows-[auto_1fr] gap-4 lg:gap-6">
		{#if data.metadata}
			{@const d = data.metadata}
			{@const isType = isMain && d.Type && d.Type !== 'no'}
			<div class="md:col-span-2 lg:col-span-1 lg:col-start-2">
				<div class="mb-2 flex items-center gap-2">
					{#if !isMain}
						<a class="anchor" href={resolve('/collections/[collection]', { collection })}>
							<i class="fa-solid fa-arrow-left"></i>
							{data.collectionTitle ?? collection}
						</a>
					{/if}
					{#if navActive}
						<div class="md:col-span-2 lg:col-span-1 lg:col-start-2 flex items-center gap-3">
							<button
								class="btn-icon preset-tonal-primary"
								disabled={!prevSlug}
								onclick={() => prevSlug && goToItem(prevSlug)}
								aria-label="Previous result"
							>
								<i class="fa-solid fa-arrow-left"></i>
							</button>
							<span class="text-sm font-medium">
								{currentIndex + 1} / {resultNavigation.ids.length}
							</span>
							<button
								class="btn-icon preset-tonal-primary"
								disabled={!nextSlug}
								onclick={() => nextSlug && goToItem(nextSlug)}
								aria-label="Next result"
							>
								<i class="fa-solid fa-arrow-right"></i>
							</button>
						</div>
					{/if}
				</div>
				<h1 class={['h1 text-balance pb-2 md:pb-4 inline', isMain && 'italic']}>
					{#if !isMain}
						{d.Unit_Title}
					{:else if d?.Accepted_Name?.trim()}
						{d.Accepted_Name}
					{:else}
						{d['Label Name']}
					{/if}

					{#if isType}
						<span class="badge preset-filled-warning-500"> {d.Type}</span>
					{/if}
				</h1>
			</div>
			<div
				class="lg:row-span-2 lg:row-start-1 w-full h-fit relative {isType
					? 'bg-warning-300'
					: 'bg-primary-900'}"
			>
				<div id="viewer" class="w-full h-[60vh]"></div>
				<a
					bind:this={downloadLinkEl}
					href={downloadUrl}
					download={`${collection}-${slug}.jpg`}
					onclick={downloadImage}
					title="Download full-size image"
					aria-busy={downloading}
					class={`h-12 w-12 text-white bg-black/40 hover:bg-black/80 ${!downloadUrl ? 'opacity-40 pointer-events-none' : ''}`}
					style="display:none"
				>
					<span class="absolute inset-0 flex items-center justify-center">
						<i class={`fa-solid fa-2xl ${downloading ? 'fa-spinner fa-spin' : 'fa-download'}`}></i>
					</span>
				</a>
				<a
					bind:this={manifestLinkEl}
					href={data.manifestUrl}
					target="_blank"
					rel="noopener"
					title="IIIF Manifest"
					class={`h-12 w-12 text-white bg-black/40 hover:bg-black/80 ${!data.manifestUrl ? 'opacity-40 pointer-events-none' : ''}`}
					style="display:none"
				>
					<img src={iiifLogo} alt="IIIF" class="h-full w-11 p-2 object-contain" />
				</a>
				{#if imageOpenFailed}
					<div
						class="absolute inset-0 flex items-center justify-center bg-surface-100-900 preset-tonal-warning"
					>
						<p>Image not available</p>
					</div>
				{/if}
			</div>
			<dl class="grid grid-cols-[1fr_3fr] justify-between h-fit">
				{#each data.structure as { label, key }}
					{@const metadataVal = (d as Record<string, any>)[key]}
					{#if metadataVal}
						<dt class="border-r-4 border-current pr-4 pt-4">
							{label}
						</dt>

						<dd class="pl-2 pt-4">
							{#if !isMain}
								{metadataVal}
							{:else}
								<a
									class="anchor"
									href={key === 'Catalog_Number'
										? resolve('/item/[collection]/[slug]', {
												collection: 'main',
												slug: metadataVal
											})
										: resolve(`/?a=${encodeURIComponent(JSON.stringify({ [key]: metadataVal }))}`)}
								>
									{#if key === 'Country'}
										{@html addFlagToCountry(metadataVal)}
									{:else if key === 'Genus' || key === 'Species'}
										<span class="italic">{metadataVal}</span>
									{:else if key === 'Accepted_Name' || key === 'Label_Name'}
										{@html setGenusAndSpeciesItalic(metadataVal, d.Genus, d.Species)}
									{:else}
										{metadataVal}
									{/if}
								</a>
							{/if}
						</dd>
					{/if}
				{/each}
			</dl>
			<small>
				The images of our herbarium specimens are published under the licence CC BY 4.0. Please cite
				as: “by Herbarium Bernense / CC BY 4.0.”
			</small>
			<p>
				Found an error? Please contact <a
					class="anchor"
					href="mailto:katja.rembold@unibe.ch"
					target="_blank"
				>
					Katja Rembold
				</a>
			</p>
		{/if}
	</div>
	{#if data.contents.length > 0}
		<section class="mt-8">
			<h2 class="h3 mb-4">On this {collection === 'display-herbarium' ? 'panel' : 'unit'}</h2>
			<ItemList items={data.contents} structure={data.contentsStructure} collection="main" />
		</section>
	{/if}
</ContentContainer>
