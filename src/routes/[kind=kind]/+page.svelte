<script lang="ts">
	import { goto } from '$app/navigation';
	import { navigating, page } from '$app/state';
	import { ARCHIVE_PAGE, archiveFeed } from '#lib/catalog/archive.svelte.ts';
	import { hasFilters, readArchive, searchSortParam, yearLabel } from '#lib/catalog/filters.ts';
	import { count } from '#lib/catalog/labels.ts';
	import { sectionPage } from '#lib/catalog/search.ts';
	import { filterUrl } from '#lib/catalog/url.ts';
	import { guestApi } from '#lib/auth/session.svelte.ts';
	import BannerCarousel from '#lib/components/catalog/BannerCarousel.svelte';
	import CatalogFilters from '#lib/components/catalog/CatalogFilters.svelte';
	import EmptyState from '#lib/components/catalog/EmptyState.svelte';
	import LoadError from '#lib/components/catalog/LoadError.svelte';
	import ResultsFeed from '#lib/components/catalog/ResultsFeed.svelte';
	import Seo from '#lib/components/catalog/Seo.svelte';
	import { loadSection, type SectionData } from '#lib/catalog/section.ts';
	import { liveQuery } from '#lib/social/card-live.svelte.ts';
	import { onMount } from 'svelte';
	import { allTags, type FilterTag } from '#lib/catalog/all-tags.ts';
	import { TOP_SIZE, hasTop } from '#lib/catalog/top.ts';
	import type { PageProps } from './$types';

	// Раздел каталога: панель фильтров (CatalogFilters), порядок и одна выдача (ResultsFeed): фильмы
	// сайта, за ними — из архива; «Показать ещё» дописывает карточки.
	let { data: page0 }: PageProps = $props();

	// Вид без фильтров — статика (+page.server.ts). Адрес с параметрами (фильтр, порядок, поиск,
	// «показано больше» при возврате с карточки) читаем только в браузере — nginx отдаёт файл без
	// учёта query — и грузим выдачу сами: из Tantivy, оценки — в её строках.
	let mounted = $state(false);
	onMount(() => (mounted = true));
	/** Адрес выдачи в браузере; `null` — вид без параметров (статика). */
	const wanted = $derived(mounted && page.url.search ? page.url.href : null);
	const asked = liveQuery(
		() => wanted,
		async (href) =>
			href
				? {
						href,
						// Размер архива — со статики: при фильтре грузится только выдача.
						data: await loadSection(fetch, new URL(href), page0.kind.slug, {
							archiveSize: page0.archiveSize
						})
					}
				: null
	);
	const answer = $derived.by((): SectionData | null => {
		const got = asked.current?.data;
		return got && got.href === wanted ? got.data : null;
	});
	/** Последняя загруженная выдача: пока грузится новая, на экране остаётся прежняя. */
	let shownData = $state<SectionData | null>(null);
	$effect(() => {
		if (answer) shownData = answer;
		else if (!wanted) shownData = null;
	});
	const data = $derived(
		!wanted ? page0 : (answer ?? (shownData?.kind.slug === page0.kind.slug ? shownData : page0))
	);

	const filtered = $derived(hasFilters(data.filters));
	// Теги — не в статике (all-tags.ts): грузим, только когда выбран тег (его название в заголовке
	// и плашке фильтра).
	let tags = $state<FilterTag[]>([]);
	$effect(() => {
		if (data.filters.tag && !tags.length) allTags().then((t) => (tags = t));
	});
	const tagName = $derived(tags.find((t) => t.slug === data.filters.tag)?.name);
	const heading = $derived(
		[data.kind.title, tagName, yearLabel(data.filters)].filter(Boolean).join(' · ')
	);
	/** Идёт переход внутри раздела (новый фильтр, порядок, страница) — выдача в загрузке. */
	const loading = $derived(
		navigating.to?.url.pathname === page.url.pathname || (!!wanted && !answer)
	);
	const total = $derived(data.list.data?.total ?? 0);
	/** Архив (archive=1, только у фильмов) — только по названию: он в Tantivy, без фильтров. */
	const archiveOn = $derived(data.kind.kind === 'movie' && readArchive(page.url));
	const feed = archiveFeed(() => (archiveOn && data.filters.q ? data.filters.q : null));
	const archive = $derived(feed.archive);
	const archiveTotal = $derived(archive?.first.total ?? 0);

	const more = (offset: number, limit?: number) =>
		sectionPage(guestApi, data.kind.kind, data.filters, data.mode, offset, limit);

	// Ряд листания на карточке: та же выдача, с теми же фильтрами и порядком.
	const row = $derived({
		filters: data.filters,
		kind: data.kind.kind,
		sort: searchSortParam(data.mode.sort)
	});

	function sortBy(value: string) {
		const sort = value === data.mode.fallback ? null : value;
		goto(filterUrl(page.url, { sort }), { reset: false });
	}
</script>

<Seo
	title={heading}
	description="{data.kind.title} в каталоге Кассандра{tagName
		? `: ${tagName}`
		: ''} — оценки, рецензии и обсуждения."
/>

<BannerCarousel banners={page0.banners} />

<!-- Шапка раздела: название крупно и число работ рядом, сортировка — справа в той же строке.
     Под баннером она связывает витрину, фильтры и сетку в одно целое. -->
<header class="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
	<div class="flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-1">
		<h1 class="text-3xl font-black tracking-tight sm:text-4xl">{heading}</h1>
		<p class="flex items-center gap-2 text-sm text-base-content/50" aria-live="polite">
			{#if loading}
				<span class="loading loading-xs loading-spinner"></span>Загружаем…
			{:else if data.list.data}
				{#if archiveOn && !data.filters.q}
					{count(total + (data.archiveSize ?? 0), data.kind.words)}
					· в архиве поиск только по названию
				{:else}
					{count(total + archiveTotal, data.kind.words)}
					{#if feed.loading}
						<span class="loading loading-xs loading-spinner"></span>ищем в архиве…
					{/if}
				{/if}
			{/if}
		</p>
		{#if hasTop(data.kind.kind)}
			<a href="/{data.kind.slug}/top" class="link text-sm font-semibold link-primary link-hover"
				>Топ-{TOP_SIZE} →</a
			>
		{/if}
	</div>
	<label class="select w-auto select-sm">
		<span class="label">Сортировка</span>
		<select
			aria-label="Сортировка"
			value={data.mode.sort}
			onchange={(e) => sortBy(e.currentTarget.value)}
		>
			{#each data.mode.options as option (option.value)}
				<option value={option.value}>{option.title}</option>
			{/each}
		</select>
	</label>
</header>

<CatalogFilters
	kind={data.kind}
	path="/{data.kind.slug}"
	filters={data.filters}
	archive={archiveOn}
	personName={data.personName}
	{tags}
/>

<div
	class={['mt-2 transition-opacity', { 'pointer-events-none opacity-40': loading }]}
	aria-busy={loading}
>
	{#if data.list.error}
		<LoadError message={data.list.error} />
	{:else if data.list.data && (data.list.data.items.length || archive?.first.items.length)}
		<ResultsFeed
			{row}
			wall={data.kind.kind === 'painting'}
			first={data.list.data}
			{more}
			ratings={data.ratings}
			{archive}
			archivePage={ARCHIVE_PAGE}
		/>
	{:else if feed.loading}
		<p class="flex items-center gap-2 py-10 text-sm text-base-content/50" role="status">
			<span class="loading loading-sm loading-spinner"></span>Ищем в архиве…
		</p>
	{:else if filtered}
		<EmptyState title="Фильмы не найдены">
			Попробуйте изменить параметры или <a href="/{data.kind.slug}" class="link link-primary"
				>сбросьте фильтры</a
			>.
		</EmptyState>
	{:else}
		<EmptyState title="Здесь пока пусто">
			В разделе «{data.kind.title}» ещё нет ни одного произведения.
		</EmptyState>
	{/if}

	{#if data.kind.kind === 'movie' && data.filters.q && !archiveOn && !data.list.data?.items.length}
		<p class="mt-6 text-sm text-base-content/60">
			Возможно, фильм есть в архиве —
			<a href={filterUrl(page.url, { archive: '1' })} class="link link-primary">поискать в архиве</a
			>.
		</p>
	{/if}
</div>
