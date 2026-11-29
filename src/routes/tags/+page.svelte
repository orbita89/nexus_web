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
	title={kind ? `Теги · ${kind.title}` : 'Теги'}
	description={kind
		? `Темы раздела «${kind.title}» в каталоге Кассандра.`
		: 'Теги каталога Кассандра: фильмы, сериалы, книги и игры с одной темой — вместе.'}
/>

<header class="mb-6">
	<h1 class="text-3xl font-black sm:text-4xl">Теги</h1>
	<p class="mt-1 text-sm text-base-content/50">
		Темы поперёк разделов: экранизация, открытый мир, постапокалипсис.
		<a href="/genres" class="link link-primary link-hover">Жанры →</a>
	</p>
</header>

<div class="mb-8 overflow-x-auto"><KindTabs current={kind ? [kind] : []} single /></div>

{#if shown.length}
	<TagDirectory tags={shown} kind={kind?.kind} label="Теги" />
{:else if kind}
	<EmptyState title="В этом разделе тегов пока нет" />
{:else}
	<EmptyState title="Тегов пока нет" />
{/if}
