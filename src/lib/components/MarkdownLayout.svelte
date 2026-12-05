<script module lang="ts">
	import MarkdownImage from '#lib/components/MarkdownImage.svelte';

	export { MarkdownImage as img };
</script>

<script lang="ts">
	let { children }: { children: import('svelte').Snippet } = $props();
</script>

<div class="prose lg:prose-lg max-w-none">
	{@render children()}
</div>
