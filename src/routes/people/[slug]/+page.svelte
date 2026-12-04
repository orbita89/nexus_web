<script lang="ts">
	import { SvelteSet } from 'svelte/reactivity';
	import { formatDate, summary, WORKS_SHOWN } from '#lib/catalog/labels.ts';
	import { errorMessage, unwrap } from '#lib/api/errors.ts';
	import { guestApi, session } from '#lib/auth/session.svelte.ts';
	import { fullFilmography, isBioHead, type PersonRole } from '#lib/catalog/person-page.ts';
	import Awards from '#lib/components/card/Awards.svelte';
	import EmptyState from '#lib/components/catalog/EmptyState.svelte';
	import ClientSection from '#lib/components/catalog/ClientSection.svelte';
	import EntityGrid from '#lib/components/catalog/EntityGrid.svelte';
	import PersonGallery from '#lib/components/catalog/PersonGallery.svelte';
	import Seo from '#lib/components/catalog/Seo.svelte';
	import ChatButton from '#lib/components/chat/ChatButton.svelte';
	import PersonLikeButton from '#lib/components/social/PersonLikeButton.svelte';
	import PersonRating from '#lib/components/social/PersonRating.svelte';
	import PersonReactions from '#lib/components/social/PersonReactions.svelte';
	import AskAiButton from '#lib/components/tutor/AskAiButton.svelte';
	import WatchButton from '#lib/components/social/WatchButton.svelte';
	import { Watch } from '#lib/social/watch.svelte.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// Фильмография по ролям (data.roles): главная роль человека — первой, внутри — новые сверху.
	// Длинный список — первые WORKS_SHOWN (только они в статике), остальное — «Показать всех».
	const person = $derived(data.person);
	// Абзацы биографии «🏆Главные награды🏆: …» и «🎬Главные проекты🎬: …» дублируют данные страницы:
	// награды — блок «Награды», проекты — вкладка «Главные проекты» (их нашёл сервер, data.topWorks).
	const paras = $derived((person.bio ?? '').split(/\n\s*\n/));
	const topWorks = $derived(data.topWorks);
	const topPara = $derived(paras.find((p) => isBioHead(p, 'Главные проекты')));
	const bio = $derived(
		paras
			.filter((p) => !isBioHead(p, 'Главные награды') && !(topWorks.length && p === topPara))
			.join('\n\n')
			.trim()
	);
	// «Показать всех»: в статике — по WORKS_SHOWN работ на роль, полный список (с оценками) —
	// один запрос за человеком при первом нажатии.
	let full = $state<{ roles: PersonRole[]; ratings: typeof person.entity_ratings } | null>(null);
	let loadingAll = $state(false);
	let allError = $state('');
	async function loadAll() {
		if (full || loadingAll) return;
		loadingAll = true;
		allError = '';
		try {
			const got = await unwrap(
				guestApi.catalog.GET('/api/v1/catalog/people/{slug}', {
					params: { path: { slug: person.slug } }
				})
			);
			full = { roles: fullFilmography(got.credits), ratings: got.entity_ratings };
		} catch (e) {
			allError = errorMessage(e);
		} finally {
			loadingAll = false;
		}
	}
	const roles = $derived(full?.roles ?? data.roles);
	// Оценки работ — в самой статической странице (только показанных), без запроса.
	const ratings = $derived(full?.ratings ?? person.entity_ratings);
	const open = new SvelteSet<string>();
	// Роли — вкладки на одном уровне; открыта главная (первая), если выбранной у этого человека нет.
	let picked = $state<string>();
	const TOP = 'top';
	const tabs = $derived([
		...(topWorks.length ? [{ key: TOP, title: 'Главные проекты', n: topWorks.length }] : []),
		...data.roles.map((r) => ({ key: r.role, title: r.title, n: r.total }))
	]);
	const tab = $derived(tabs.find((t) => t.key === picked)?.key ?? tabs[0]?.key);
	const active = $derived(roles.find((r) => r.role === tab));
	const watch = new Watch(() => person.slug, 'people');
</script>

<Seo
	title={person.full_name}
	description={summary(bio) || `${person.full_name}: фильмы, сериалы, книги и игры в Кассандра.`}
	image={person.photo_url}
/>

<header
	class="mb-10 flex flex-col items-center gap-6 text-center sm:flex-row sm:items-start sm:text-left"
>
	<PersonGallery name={person.full_name} photoUrl={person.photo_url} photos={person.photos} />
	<div class="min-w-0">
		<p class="text-xs font-semibold tracking-widest text-primary uppercase">Человек</p>
		<h1 class="mt-1 text-3xl font-black sm:text-5xl">{person.full_name}</h1>
		{#if person.original_name && person.original_name !== person.full_name}
			<p class="mt-1 text-lg text-base-content/70">{person.original_name}</p>
		{/if}
		{#if person.birth_date}
			<p class="mt-2 text-sm text-base-content/70">
				Дата рождения: {formatDate(person.birth_date)}
			</p>
		{/if}
		<div class="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
			<PersonRating
				slug={person.slug}
				average={person.rating.average}
				total={person.rating.count}
			/>
			<PersonLikeButton slug={person.slug} likesCount={person.likes_count} />
			<WatchButton {watch} />
			<AskAiButton slug={person.slug} title={person.full_name} target="person" />
			<ChatButton
				meta={{
					room: `person:${person.slug}`,
					title: person.full_name,
					href: `/people/${person.slug}`,
					image: person.photo_url ?? null
				}}
			/>
		</div>
		<div class="mt-3 flex justify-center sm:justify-start">
			<PersonReactions slug={person.slug} initial={person.reactions} />
		</div>
		{#if bio}
			<p class="mt-4 max-w-2xl leading-relaxed whitespace-pre-line text-base-content/80">
				{bio}
			</p>
		{/if}
	</div>
</header>

{#if person.awards.length}
	<!-- Награды человека: с работой, за которую он номинирован. -->
	<Awards awards={person.awards} withEntity />
{/if}

{#if session.status === 'authed'}
	<!-- Заметка — только у вошедших: гость её код не качает. -->
	{#await import('#lib/components/card/MyNote.svelte') then { default: MyNote }}
		<MyNote slug={person.slug} target="people" />
	{/await}
{/if}

<section aria-label="Фильмография">
	{#if tabs.length > 1}
		<div class="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Деятельность">
			{#each tabs as r (r.key)}
				{@const current = r.key === tab}
				<button
					type="button"
					role="tab"
					id="tab-{r.key}"
					aria-selected={current}
					aria-controls="panel-{r.key}"
					tabindex={current ? 0 : -1}
					class={[
						'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
						current
							? 'border-transparent bg-primary text-primary-content'
							: 'border-base-content/10 bg-base-200/60 text-base-content/70 hover:border-base-content/30 hover:text-base-content'
					]}
					onclick={() => (picked = r.key)}
					onkeydown={(e) => {
						const i = tabs.findIndex((x) => x.key === r.key);
						const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
						if (!step) return;
						e.preventDefault();
						const next = tabs[(i + step + tabs.length) % tabs.length];
						picked = next.key;
						document.getElementById(`tab-${next.key}`)?.focus();
					}}
				>
					{r.title}
					<span class="ml-1 text-xs opacity-80">{r.n}</span>
				</button>
			{/each}
		</div>
	{/if}
	{#if tab === TOP}
		<div id="panel-top" role="tabpanel" aria-labelledby="tab-top">
			<EntityGrid entities={topWorks} {ratings} />
		</div>
	{:else if active}
		{@const role = active}
		{@const all = open.has(role.role)}
		{@const captions = new Map(role.works.map((w) => [w.entity.id, w.caption]))}
		<section
			id="panel-{role.role}"
			role={tabs.length > 1 ? 'tabpanel' : undefined}
			aria-labelledby={tabs.length > 1 ? `tab-${role.role}` : undefined}
		>
			{#if tabs.length === 1}
				<h3 class="mb-3 flex items-baseline gap-2 text-lg font-semibold">
					{role.title}
					<span class="text-sm font-normal text-base-content/70">{role.total}</span>
				</h3>
			{/if}
			<EntityGrid
				row={{ filters: { person: data.person.slug, role: role.role }, sort: 'new' }}
				entities={(all ? role.works : role.works.slice(0, WORKS_SHOWN)).map((w) => w.entity)}
				caption={(e) => captions.get(e.id)}
				{ratings}
			/>
			{#if role.total > WORKS_SHOWN}
				<button
					type="button"
					class="btn mt-4 btn-outline btn-sm"
					aria-expanded={all}
					disabled={loadingAll}
					onclick={async () => {
						if (all) return open.delete(role.role);
						await loadAll();
						if (full) open.add(role.role);
					}}
				>
					{#if loadingAll}<span class="loading loading-xs loading-spinner"></span>{/if}
					{all ? 'Свернуть' : `Показать всех (${role.total})`}
				</button>
				{#if allError}<p role="alert" class="mt-2 text-sm text-error">{allError}</p>{/if}
			{/if}
		</section>
	{:else}
		<EmptyState title="Работ пока нет" />
	{/if}
</section>

<!-- Комментарии о человеке: грузятся в браузере и только когда до них долистали (ClientSection) —
     людей очень много, и запрос к API на каждое открытие страницы ни к чему. -->
<div class="mt-12">
	<ClientSection id="comments" title="Комментарии" placeholder="h-24">
		<!-- Комментарии грузятся в браузере, и код формы — тоже: не в первой загрузке страницы. -->
		{#await import('#lib/components/social/TargetComments.svelte') then { default: TargetComments }}
			<TargetComments kind="person" slug={person.slug} />
		{/await}
	</ClientSection>
</div>
