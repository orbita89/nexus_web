<script lang="ts">
	import { page } from '$app/state';
	import { unwrap } from '#lib/api/errors.ts';
	import type { SchemaReview, SchemaThread } from '#lib/api/generated/social.ts';
	import { session } from '#lib/auth/session.svelte.ts';
	import { withQuery } from '#lib/catalog/url.ts';
	import {
		browserApi,
		freshHeaders,
		liveQuery,
		type CardLive
	} from '#lib/social/card-live.svelte.ts';
	import { canCreateThreads } from '#lib/social/forum.ts';
	import type { MyReviewState } from '#lib/social/my-review.svelte.ts';
	import { useMyVotes } from '#lib/social/review-votes.svelte.ts';
	import { loginUrl } from '#lib/utils/redirect.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import LoadError from '#lib/components/catalog/LoadError.svelte';
	import ReviewCard from '#lib/components/social/ReviewCard.svelte';
	import ThreadItem from '#lib/components/social/ThreadItem.svelte';
	import ReviewComposer from './ReviewComposer.svelte';

	// Рецензии и обсуждения в стиле обсуждения подборки:
	// - две вкладки-пилюли «Рецензии N / Обсуждения N», по умолчанию открыты рецензии;
	// - сверху капсула «Что думаете? Напишите рецензию…» — открывает форму рецензии с оценкой
	//   на её месте (ReviewComposer); во вкладке обсуждений — «Начать обсуждение…»;
	// - до SHOWN записей отдельными карточками, свежее сверху, текст рецензии — 3 строки;
	// - «Все рецензии (N) →» / «Все обсуждения (N) →» — только в своей вкладке и только если записей
	//   больше, чем видно.
	// Только в браузере (ClientSection).
	let {
		slug,
		live,
		my,
		released,
		threadsCount
	}: {
		slug: string;
		live: CardLive;
		my: MyReviewState;
		released: boolean;
		/** Тем форума — из сводки карточки: сами темы грузим, только когда открыли вкладку. */
		threadsCount?: number;
	} = $props();

	// Лента смонтирована — до неё долистали (ClientSection): теперь нужна своя рецензия (форма;
	// её нет по снимку «моего» — запроса не будет). Свои голоса за рецензии — только если в ленте
	// есть рецензии с текстом: голосовать не за что — незачем и спрашивать.
	const votes = useMyVotes();
	$effect(() => {
		my.want();
	});
	$effect(() => {
		if (reviewEntries.length) votes.want();
	});

	/** Записей в каждой вкладке. */
	const SHOWN = 4;
	/** Рецензий берём с запасом: оценки без текста в ленту не попадают. */
	const FETCH_REVIEWS = 8;

	type Entry =
		| { kind: 'review'; at: string; review: SchemaReview }
		| { kind: 'thread'; at: string; thread: SchemaThread };
	type Filter = Entry['kind'];

	// По умолчанию — рецензии.
	let filter = $state<Filter>('review');
	/** Вкладку «Обсуждения» открывали: только тогда грузим темы. */
	let threadsWanted = $state(false);
	$effect(() => {
		if (filter === 'thread') threadsWanted = true;
	});

	const reviewsFeed = liveQuery(
		() => ({ slug, version: live.version }),
		({ slug, version }) =>
			unwrap(
				browserApi().social.GET('/api/v1/social/entities/{slug}/reviews', {
					params: { path: { slug }, query: { sort: 'new', limit: FETCH_REVIEWS } },
					headers: freshHeaders(version)
				})
			)
	);
	const threadsFeed = liveQuery(
		() => (threadsWanted ? { slug, version: live.version } : null),
		async (key) =>
			key
				? unwrap(
						browserApi().social.GET('/api/v1/social/entities/{slug}/threads', {
							params: { path: { slug: key.slug }, query: { limit: SHOWN } }
						})
					)
				: null
	);
	// Ошибка и «грузится» — по открытой вкладке.
	const feed = $derived(filter === 'thread' ? threadsFeed : reviewsFeed);

	const reviews = $derived(reviewsFeed.current?.data);
	const threads = $derived(threadsFeed.current?.data ?? null);
	const reviewsTotal = $derived(reviews?.total ?? 0);
	const threadsTotal = $derived(threads?.total ?? threadsCount ?? 0);
	// Оценка без текста — не запись ленты, её видно в шапке.
	const reviewEntries = $derived(
		(reviews?.items ?? [])
			.filter((r) => r.body)
			.map((review) => ({ kind: 'review' as const, at: review.created_at, review }))
	);
	const entries = $derived.by((): Entry[] => {
		const all: Entry[] =
			filter === 'review'
				? reviewEntries
				: (threads?.items ?? []).map((thread) => ({
						kind: 'thread' as const,
						at: thread.last_post_at,
						thread
					}));
		return all.sort((a, b) => b.at.localeCompare(a.at)).slice(0, SHOWN);
	});
	const shownOf = (kind: Entry['kind']) => entries.filter((e) => e.kind === kind).length;
	// Ссылка на полный список — если в нём больше, чем видно здесь (в своей вкладке).
	const moreReviews = $derived(filter === 'review' && reviewsTotal > shownOf('review'));
	const moreThreads = $derived(filter === 'thread' && threadsTotal > shownOf('thread'));

	const tabs = $derived<{ value: Filter; title: string; total?: number }[]>([
		{ value: 'review', title: 'Рецензии', total: reviewsTotal },
		{ value: 'thread', title: 'Обсуждения', total: threadsTotal }
	]);

	const newThread = $derived(withQuery('/forum/new', { entity: slug }));
	const canThread = $derived(
		session.status === 'guest' ||
			(session.status === 'authed' && canCreateThreads(session.user?.role))
	);
	// Рецензия у человека одна: когда она уже написана, приглашение и кнопка «Рецензия» не нужны —
	// правка идёт кнопкой «Изменить» на самой записи.
	const mine = $derived(!!my.review?.body);

	// Капсула «поля ввода» и круглая кнопка в ней — как в обсуждении подборки. Кнопка —
	// переливающийся оранжевый, как «Сохранить» в заметке: написать рецензию — главное действие.
	const capsule =
		'flex items-center gap-2 rounded-3xl bg-base-200/70 p-1.5 pl-3 ring-1 ring-base-content/10 transition hover:ring-base-content/30';
	const round =
		'btn-shimmer flex size-10 shrink-0 items-center justify-center rounded-full shadow-md shadow-primary/25';
</script>

{#snippet pen()}
	<svg
		class="size-4"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
		><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg
	>
{/snippet}

{#snippet bubble()}
	<svg
		class="size-4"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12z" /></svg
	>
{/snippet}

<!-- Вид — как обсуждение подборки (CollectionComments): вкладки-пилюли со счётчиком, поле ввода
     капсулой сверху, каждая запись — отдельной карточкой. Но это рецензии: «поле» не отправляет
     сообщение, а открывает форму рецензии с оценкой (ReviewComposer), а у записи — оценка,
     спойлер, «Читать полностью» и 👍/👎. -->
<div>
	<!-- Вкладки -->
	<div role="tablist" aria-label="Что показывать" class="mb-4 flex flex-wrap gap-2">
		{#each tabs as tab (tab.value)}
			<button
				role="tab"
				aria-selected={filter === tab.value}
				class={[
					'inline-flex h-9 items-center gap-2 rounded-full px-4 text-sm font-semibold ring-1 transition-colors',
					filter === tab.value
						? 'bg-base-content/10 text-base-content ring-base-content/15'
						: 'text-base-content/60 ring-base-content/10 hover:bg-base-content/5 hover:text-base-content'
				]}
				onclick={() => (filter = tab.value)}
				>{tab.title}{#if tab.total}<span
						class="rounded-full bg-base-content/10 px-2 py-0.5 text-xs font-medium text-base-content/70 tabular-nums"
						>{tab.total}</span
					>{/if}</button
			>
		{/each}
	</div>

	<!-- Поле ввода — сверху, капсулой с круглой кнопкой, как в обсуждении подборки. -->
	<div class="mb-5">
		{#if released && my.composing}
			<div class="rounded-2xl bg-base-200/60 px-4 ring-1 ring-base-content/10 sm:px-5">
				<ReviewComposer {my} {released} />
			</div>
		{:else if filter === 'thread'}
			<!-- Вкладка обсуждений — своё действие: начать тему. Рецензии её не касаются. -->
			{#if canThread}
				<a
					href={session.status === 'guest' ? loginUrl(page.url) : newThread}
					class={capsule}
					aria-label="Начать обсуждение"
				>
					<span class="min-w-0 flex-1 truncate py-2 text-sm text-base-content/50"
						>Начать обсуждение…</span
					>
					<span class={round}>{@render bubble()}</span>
				</a>
			{/if}
		{:else if mine}
			<!-- Рецензия у человека одна и она уже написана: правка — кнопкой «Изменить» на ней. -->
		{:else if session.status === 'guest'}
			<a
				href={loginUrl(page.url)}
				class="block rounded-2xl bg-base-200/60 px-5 py-4 text-sm text-base-content/60 ring-1 ring-base-content/5 transition hover:text-base-content"
				>Войдите, чтобы написать рецензию или начать обсуждение →</a
			>
		{:else if released && session.status === 'authed' && my.loaded}
			<button class={[capsule, 'w-full text-left']} onclick={() => (my.composing = true)}>
				{#if session.user}<Avatar user={session.user} size="w-8" />{/if}
				<span class="min-w-0 flex-1 truncate py-2 text-sm text-base-content/50"
					>Что думаете? Напишите рецензию…</span
				>
				<span class={round} aria-label="Написать рецензию">{@render pen()}</span>
			</button>
		{:else}
			<p
				class="rounded-2xl bg-base-200/40 px-5 py-4 text-sm text-base-content/50 ring-1 ring-base-content/5"
			>
				{released ? 'Что думаете о фильме?' : 'Рецензии откроются после премьеры'}
			</p>
		{/if}
	</div>

	<!-- Записи -->
	<!-- Темы ещё не грузили (вкладку только открыли) — тоже «грузится», а не ошибка. -->
	{#if !feed.current || (feed.current.data === null && !feed.current.error)}
		<div class="h-24 w-full skeleton rounded-2xl" aria-hidden="true"></div>
	{:else if feed.current.error}
		<LoadError message={feed.current.error} onretry={feed.retry} />
	{:else if entries.length}
		<ul class="flex flex-col gap-2" aria-label={filter === 'thread' ? 'Обсуждения' : 'Рецензии'}>
			{#each entries as entry (entry.kind + (entry.kind === 'review' ? entry.review.id : entry.thread.id))}
				<li class="min-w-0 rounded-2xl bg-base-200/50 p-3 ring-1 ring-base-content/5 sm:p-4">
					{#if entry.kind === 'review'}
						<ReviewCard
							review={entry.review}
							flat
							lines={3}
							onremoved={() => live.refresh()}
							oncomments={() => live.refresh()}
							onedit={() => (my.composing = true)}
						/>
					{:else}
						<ThreadItem thread={entry.thread} flat />
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p class="rounded-2xl bg-base-200/40 px-5 py-8 text-center text-sm text-base-content/45">
			{filter === 'thread' ? 'Обсуждений пока нет.' : 'Рецензий пока нет — напишите первую.'}
		</p>
	{/if}

	{#if moreReviews || moreThreads}
		<a
			href="{page.url.pathname}/{moreReviews ? 'reviews' : 'threads'}"
			class="mx-auto mt-4 block w-fit rounded-full px-5 py-2 text-sm text-base-content/60 ring-1 ring-base-content/10 transition hover:bg-base-content/5 hover:text-base-content"
			>{moreReviews ? `Все рецензии (${reviewsTotal})` : `Все обсуждения (${threadsTotal})`} →</a
		>
	{/if}
</div>
