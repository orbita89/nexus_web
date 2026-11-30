<script lang="ts">
	import { goto } from '$app/navigation';
	import { unwrap } from '#lib/api/errors.ts';
	import type { SchemaEntitySummary } from '#lib/api/generated/catalog.ts';
	import { entityHref } from '#lib/catalog/kinds.ts';
	import { forgetRow, localNeighbours, markSeen, readRow, recentlySeen } from '#lib/catalog/row.ts';
	import { neighbours, searchPage } from '#lib/catalog/search.ts';
	import { browserApi, liveQuery } from '#lib/social/card-live.svelte.ts';

	// Листание картин прямо на карточке. Ряд — тот список, из которого сюда пришли: соседей в нём
	// считает бэкенд (GET /entities/{slug}/neighbors с теми же фильтрами, что были у списка).
	// Ряд кончился или его нет (прямой заход) — идут похожие, кончились и они — случайная картина:
	// «следующая» есть всегда. Адреса чистые: параметры ряда живут в sessionStorage (row.ts).
	//
	// Холст приходит сюда снипетом: стрелки стоят под ним и не лежат на живописи. Кнопка поверх лица — последнее, что нужно сайту о картинах.
	let {
		slug,
		similar: baked,
		children,
		tools
	}: {
		slug: string;
		/** Похожие из статики страницы; нет — спрашиваем в браузере. */
		similar?: SchemaEntitySummary[];
		children: import('svelte').Snippet;
		/** Середина панели под холстом: «Во весь экран» и размер. Стрелки встают по её краям. */
		tools?: import('svelte').Snippet;
	} = $props();

	const SIMILAR = 12;

	// Эту карточку видели: следующая постарается её не предлагать.
	$effect(() => markSeen(slug));

	/** Соседи по ряду: без ряда и на его краях — пусто. */
	const around = liveQuery(
		() => slug,
		async (slug) => {
			const row = readRow();
			if (!row) return null;
			// Внутри показанного списка соседи известны и так — запрос только на его краях.
			const local = localNeighbours(row, slug);
			if (local) return local;
			const found = await neighbours(browserApi(), slug, row.filters, {
				kind: row.kind,
				sort: row.sort
			});
			// Работы в ряду нет (ушли в похожие, сменился фильтр) — ряд больше не нужен.
			if (!found.prev && !found.next) forgetRow();
			return found;
		}
	);
	const prev = $derived(around.current?.data?.prev ?? null);
	const next = $derived(around.current?.data?.next ?? null);
	/** Ряд ответил и соседа в нём нет — дальше ведут похожие, а за ними случайная. */
	const beyondRow = $derived(!!around.current && !next);

	const fetched = liveQuery(
		() => (baked === undefined ? slug : null),
		async (slug) => {
			if (!slug) return null;
			const found = await unwrap(
				browserApi().catalog.GET('/api/v1/catalog/entities/{slug}/similar', {
					params: { path: { slug }, query: { limit: SIMILAR } }
				})
			);
			return found.items.filter((item) => item.kind === 'painting');
		}
	);
	const similar = $derived(
		baked ? baked.filter((item) => item.kind === 'painting') : fetched.current?.data
	);
	// Не первая похожая, а случайная из подбора и мимо недавно показанных: иначе две картины
	// начинают указывать друг на друга и листание ходит по кругу.
	const nextSimilar = $derived.by(() => {
		const pool = similar ?? [];
		const seen = new Set(recentlySeen());
		const fresh = pool.filter((item) => !seen.has(item.slug));
		const choose = fresh.length ? fresh : pool;
		return choose.length ? choose[Math.floor(Math.random() * choose.length)] : null;
	});

	// Подбор пришёл пустым — берём случайную картину каталога (sort=random на стороне бэкенда).
	const random = liveQuery(
		() => (beyondRow && similar && !nextSimilar ? slug : null),
		async (slug): Promise<SchemaEntitySummary | null> => {
			if (!slug) return null;
			const found = await searchPage(
				browserApi(),
				{},
				{ kind: 'painting', sort: 'random', limit: 1, offset: 0 }
			);
			const pick = found.items[0];
			return pick && pick.slug !== slug ? pick : null;
		}
	);

	const prevHref = $derived(prev ? entityHref(prev) : null);
	const beyond = $derived(nextSimilar ?? random.current?.data ?? null);
	const nextHref = $derived(
		next ? entityHref(next) : beyondRow && beyond ? entityHref(beyond) : null
	);

	function go(href: string | null) {
		if (href) void goto(href);
	}
</script>

<!-- Стрелки клавиатуры листают, пока фокус не в поле ввода. -->
<svelte:window
	onkeydown={(e) => {
		if (e.target !== document.body || e.altKey || e.ctrlKey || e.metaKey) return;
		if (e.key === 'ArrowLeft') go(prevHref);
		if (e.key === 'ArrowRight') go(nextHref);
	}}
/>

<!-- Одна стеклянная капсула под холстом: ‹ [Во весь экран · размер] ›. Стрелки на одном уровне с
     кнопкой просмотра, а не отдельным рядом: по высоте теряем один ряд, а не два. Нет соседа —
     стрелка гаснет на своём месте, чтобы капсула не прыгала на краях ряда. -->
{#snippet arrow(href: string | null, label: string, glyph: string)}
	{#if href}
		<a
			{href}
			aria-label={label}
			class="flex size-9 items-center justify-center rounded-full text-lg leading-none text-base-content/70 transition hover:bg-base-100 hover:text-primary"
			>{glyph}</a
		>
	{:else}
		<span
			class="flex size-9 items-center justify-center text-lg leading-none text-base-content/20"
			aria-hidden="true">{glyph}</span
		>
	{/if}
{/snippet}

<div>
	<div class="min-w-0">{@render children()}</div>
	<nav
		class="mx-auto mt-4 flex w-fit items-center gap-1 rounded-full bg-base-200/70 p-1 ring-1 ring-base-content/10 backdrop-blur-md"
		aria-label="Картина"
	>
		{@render arrow(prevHref, 'Предыдущая картина', '‹')}
		{@render tools?.()}
		{@render arrow(nextHref, 'Следующая картина', '›')}
	</nav>
</div>
