<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { kindsBySlugs } from '#lib/catalog/kinds.ts';
	import { tagTotal } from '#lib/catalog/tags.ts';
	import EmptyState from '#lib/components/catalog/EmptyState.svelte';
	import KindTabs from '#lib/components/catalog/KindTabs.svelte';
	import Seo from '#lib/components/catalog/Seo.svelte';
	import TagDirectory from '#lib/components/catalog/TagDirectory.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Статика одна на все вкладки: ?kind читаем после гидрации (nginx отдаёт файл без query).
	let mounted = $state(false);
	onMount(() => (mounted = true));
	const kind = $derived(
		mounted ? kindsBySlugs(page.url.searchParams.get('kind') ?? undefined)[0] : undefined
	);
	const shown = $derived(
		data.tags
			.filter((t) => !kind || tagTotal(t, kind.kind) > 0)
			.toSorted((a, b) => a.name.localeCompare(b.name, 'ru'))
	);
</script>

<Seo
	title={kind ? `Жанры · ${kind.title}` : 'Жанры'}
	description={kind
		? `Жанры раздела «${kind.title}» в каталоге Кассандра.`
		: 'Жанры каталога Кассандра: фильмы, сериалы, книги, игры и картины по жанрам.'}
/>

<header class="mb-6">
	<h1 class="text-3xl font-black sm:text-4xl">Жанры</h1>
	<p class="mt-1 text-sm text-base-content/50">
		Чем произведение является: боевик, антиутопия, портрет.
		<a href="/tags" class="link link-primary link-hover">Теги →</a>
	</p>
</header>

<div class="mb-8 overflow-x-auto"><KindTabs current={kind ? [kind] : []} single /></div>

{#if shown.length}
	<TagDirectory tags={shown} kind={kind?.kind} label="Жанры" />
{:else if kind}
	<EmptyState title="В этом разделе жанров пока нет" />
{:else}
	<EmptyState title="Жанров пока нет" />
{/if}
