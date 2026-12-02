<script lang="ts">
	import { count } from '#lib/catalog/labels.ts';
	import { studioHref } from '#lib/catalog/studios.ts';

	// Карточка студии: логотип на светлой плашке (почти все знаки — тёмные на прозрачном и на
	// тёмном фоне пропадают), без логотипа — первая буква; ниже название и число работ.
	let {
		studio
	}: { studio: { slug: string; name: string; count: number; logo_url?: string | null } } = $props();
</script>

<a href={studioHref(studio.slug)} class="studio">
	<span class="logo">
		{#if studio.logo_url}
			<img src={studio.logo_url} alt="" loading="lazy" />
		{:else}
			<span class="letter">{studio.name.slice(0, 1)}</span>
		{/if}
	</span>
	<span class="min-w-0">
		<span class="name">{studio.name}</span>
		<span class="count">{count(studio.count, ['работа', 'работы', 'работ'])}</span>
	</span>
</a>

<style>
	.studio {
		display: flex;
		align-items: center;
		gap: 0.875rem;
		height: 100%;
		border-radius: 1.25rem;
		padding: 0.75rem;
		background: var(--color-base-200);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06);
		transition:
			transform 0.25s,
			box-shadow 0.25s;
	}
	.studio:hover {
		transform: translateY(-2px);
		box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--color-primary) 50%, transparent);
	}
	.logo {
		display: grid;
		place-items: center;
		width: 4.5rem;
		height: 3.25rem;
		flex-shrink: 0;
		border-radius: 0.75rem;
		padding: 0.5rem;
		background: oklch(96% 0.005 80);
	}
	.logo img {
		max-width: 100%;
		max-height: 100%;
		object-fit: contain;
	}
	.letter {
		font-size: 1.25rem;
		font-weight: 800;
		color: oklch(30% 0.02 80);
	}
	.name {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
	}
	.studio:hover .name {
		color: var(--color-primary);
	}
	.count {
		display: block;
		font-size: 0.8125rem;
		color: color-mix(in oklch, var(--color-base-content) 50%, transparent);
	}
	@media (prefers-reduced-motion: reduce) {
		.studio {
			transition: none;
		}
	}
</style>
