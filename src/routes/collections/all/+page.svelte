<script lang="ts">
	import EmptyState from '#lib/components/catalog/EmptyState.svelte';
	import LoadError from '#lib/components/catalog/LoadError.svelte';
	import Pagination from '#lib/components/catalog/Pagination.svelte';
	import Seo from '#lib/components/catalog/Seo.svelte';
	import CollectionCard from '#lib/components/social/CollectionCard.svelte';
	import NewCollection from '#lib/components/social/NewCollection.svelte';
	import { page } from '$app/state';
	import { guestApi } from '#lib/auth/session.svelte.ts';
	import { settle } from '#lib/catalog/load.ts';
	import { readOffset, readText } from '#lib/catalog/url.ts';
	import { liveQuery } from '#lib/social/card-live.svelte.ts';
	import { collectionsPage } from '#lib/social/collections.ts';
	import { onMount } from 'svelte';
	import type { PageProps } from './$types';

	let { data: page0 }: PageProps = $props();

	// Страница статическая (+page.server.ts): в page0 — новые публичные коллекции, первая страница.
	// Поиск и сдвиг читаем только в браузере (nginx отдаёт файл без учёта query) и грузим сами.
	let mounted = $state(false);
	onMount(() => (mounted = true));
	const q = $derived(mounted ? readText(page.url, 'q') : undefined);
	const offset = $derived(mounted ? readOffset(page.url) : 0);
	const isDefault = $derived(!q && !offset);
	const asked = liveQuery(
		() => ({ q, offset }),
		async (key) => ({
			...key,
			list: key.q || key.offset ? await settle(collectionsPage(guestApi, key)) : null
		})
	);
	const answer = $derived.by(() => {
		const d = asked.current?.data;
		return d && d.q === q && d.offset === offset ? d.list : null;
	});
	const loading = $derived(!isDefault && !answer);
	const data = $derived({
		q,
		collections: isDefault
			? { data: page0.collections, error: null }
			: (answer ?? { data: null, error: null })
	});
</script>

<Seo
	title={data.q ? `Коллекции: ${data.q}` : 'Все коллекции'}
	description="Подборки фильмов, сериалов, книг и игр от пользователей Кассандра."
/>

<header class="mb-8 flex flex-wrap items-end justify-between gap-4">
	<div>
		<h1 class="text-3xl font-black sm:text-4xl">
			{data.q ? `Коллекции: ${data.q}` : 'Все коллекции'}
		</h1>
		<p class="mt-1 text-sm text-base-content/50">
			Подборки пользователей: фильмы, сериалы, книги и игры вперемешку.
		</p>
	</div>
	<div class="flex flex-wrap gap-2">
		<a href="/collections" class="btn btn-ghost">← Подборки редакции</a>
		<NewCollection />
	</div>
</header>

<!-- Поиск по названию и описанию: ?q= (Tantivy, приватных в индексе нет). -->
<form method="GET" action="/collections/all" role="search" class="mb-6 flex max-w-xl gap-2">
	<input
		type="search"
		name="q"
		value={q ?? ''}
		placeholder="Название коллекции"
		aria-label="Найти коллекцию"
		class="input w-full"
	/>
	<button class="btn btn-primary">Найти</button>
</form>

{#if data.collections.error}
	<LoadError message={data.collections.error} />
{:else if loading}
	<div class="h-64 animate-pulse rounded-box bg-base-200" aria-hidden="true"></div>
{:else if data.collections.data?.items.length}
	<ul class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Коллекции">
		{#each data.collections.data.items as collection (collection.id)}
			<li><CollectionCard {collection} /></li>
		{/each}
	</ul>
	<Pagination
		total={data.collections.data.total}
		limit={data.collections.data.limit}
		offset={data.collections.data.offset}
	/>
{:else if data.q}
	<EmptyState title="Ничего не нашлось">
		По запросу «{data.q}» коллекций нет.
		<a href="/collections/all" class="link link-primary">Все коллекции</a>.
	</EmptyState>
{:else}
	<EmptyState title="Коллекций пока нет"
		>Соберите первую — например, «Лучшая фантастика».</EmptyState
	>
{/if}
