<script lang="ts">
	import { onMount } from 'svelte';
	import { bannerHtmlText } from '#lib/catalog/bannerHtml.ts';

	// content_html баннера/слайда: в браузере — через DOMPurify, при SSR — только текст.
	let { html, class: klass = '' }: { html: string; class?: string } = $props();

	// DOMPurify (~11 КБ br) — отдельным файлом и только когда такой баннер есть на странице.
	let sanitize = $state<(html: string) => string>();
	onMount(() => {
		import('#lib/catalog/bannerSanitize.ts').then((m) => (sanitize = m.sanitizeBannerHtml));
	});
</script>

<div class="banner-html {klass}">
	{#if sanitize}
		<!-- eslint-disable-next-line svelte/no-at-html-tags -- санитизировано DOMPurify -->
		{@html sanitize(html)}
	{:else}
		<p>{bannerHtmlText(html)}</p>
	{/if}
</div>

<style>
	.banner-html :global(h1),
	.banner-html :global(h2),
	.banner-html :global(h3) {
		font-weight: 800;
		line-height: 1.15;
		font-size: 1.25rem;
	}
	.banner-html :global(p) {
		margin-top: 0.35rem;
	}
	.banner-html :global(a) {
		text-decoration: underline;
	}
	/* Картинки (постеры) — ровной строкой маленьких карточек. */
	.banner-html :global(img) {
		display: inline-block;
		height: 5rem;
		width: auto;
		margin: 0.5rem 0.5rem 0 0;
		border-radius: 0.375rem;
		box-shadow: 0 4px 14px rgb(0 0 0 / 0.45);
		vertical-align: bottom;
	}
	.banner-html :global(ul) {
		list-style: disc;
		padding-left: 1.25rem;
	}
	@media (min-width: 640px) {
		.banner-html :global(h1),
		.banner-html :global(h2) {
			font-size: 1.75rem;
		}
		.banner-html :global(img) {
			height: 7rem;
		}
	}
</style>
