<script lang="ts">
	import { imageAt, widthSet } from '#lib/catalog/image-size.ts';
	import ContinueStrip from '#lib/components/catalog/ContinueStrip.svelte';
	import ReadingNow from '#lib/components/catalog/ReadingNow.svelte';
	import PersonAvatar from '#lib/components/catalog/PersonAvatar.svelte';
	import RoomIcon from '#lib/components/chat/RoomIcon.svelte';
	import HeroSearch from '#lib/components/catalog/HeroSearch.svelte';
	import Poster from '#lib/components/catalog/Poster.svelte';
	import { activityLabel } from '#lib/chat/rooms.ts';
	import { count } from '#lib/catalog/labels.ts';
	import { asKind, entityHref } from '#lib/catalog/kinds.ts';
	import Seo from '#lib/components/catalog/Seo.svelte';
	import StudioCard from '#lib/components/catalog/StudioCard.svelte';
	import { page } from '$app/state';
	import { session } from '#lib/auth/session.svelte.ts';
	import { loginUrl } from '#lib/utils/redirect.ts';
	import { kindByApi } from '#lib/catalog/kinds.ts';
	import { SPOTS_PER_KIND } from '#lib/catalog/home-page.ts';
	import { onMount } from 'svelte';
	// Данные — загрузчик главной.
	import type { PageServerData } from './$types';

	// Главная v2: верх тот же (Кассандра и поиск), ниже — не стены постеров, а витрина:
	// разделы плитками (обложки — акцент, а не обои), рейтинг списком, подборки и сообщество.
	let { data }: { data: PageServerData } = $props();

	const sections = $derived(data.sections.filter((s) => s.items.length));
	/** Плитки разделов: первая (фильмы) — крупная. */
	const tiles = $derived(
		sections.map((s) => ({
			...s,
			covers: s.items.filter((e) => e.cover_url).slice(1, 4),
			// Мозаика: шесть обложек с лучшей оценкой — плитка про раздел, а не про одну работу.
			wall: s.items
				.filter((e) => e.cover_url)
				.toSorted((a, b) => (b.rating ?? 0) - (a.rating ?? 0))
				.slice(0, 6)
		}))
	);
	// Люди (сначала с фото) и подборки (редакции, затем публичные) — уже отобраны загрузчиком.
	const faces = $derived(data.people);
	const featured = $derived(data.collections);
	/**
	 * Афиша: по одной работе из каждого раздела — фильм, сериал, книга, игра, картина — сменяются
	 * сами. Одна вечная «Обсессия» говорила бы, что тут только кино.
	 */
	const spots = $derived(
		// По кругу: 1-й фильм, 1-й сериал, 1-я книга… потом вторые — сортировка устойчивая.
		sections
			.flatMap((s) => {
				const list = s.items.filter((x) => x.cover_url).slice(0, SPOTS_PER_KIND);
				return list.map((e, n) => ({
					entity: e,
					kind: s.one,
					n,
					of: list.length,
					rating: e.rating
				}));
			})
			.toSorted((a, b) => a.n - b.n)
	);
	/** «Актуальное»: по три первых из каждого раздела вперемешку — чарт без пустот. */
	const picks = $derived(
		[0, 1, 2]
			.flatMap((n) =>
				sections.flatMap((s) => {
					const e = s.items.filter((x) => !spotIds.has(x.slug))[n];
					return e ? [{ entity: e, kind: s.one }] : [];
				})
			)
			.slice(0, 10)
	);
	const spotIds = $derived(new Set(spots.map((s) => s.entity.slug)));
	/** Вкладки афиши — разделы, у которых есть кадры. */
	const spotKinds = $derived([...new Set(spots.map((s) => s.kind))]);
	let active = $state(0);
	/** «Спросите ИИ»: выбранный жанр, о нём и открывается чат. */
	let askTag = $state<{ slug: string; name: string } | null>(null);
	let askOpen = $state(false);
	/** «портрет» → «Портрет»: часть меток в справочнике со строчной. */
	const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
	/** Чипы «Спросите ИИ»: все жанры блока и вдобавок популярные темы — «Авторское кино» и т.п. */
	const askTags = $derived(
		[
			...new Map(
				[...data.genres.map((g) => g.tag), ...data.themes.slice(0, 8)].map((t) => [t.slug, t])
			).values()
		].slice(0, 18)
	);
	function ask(tag: { slug: string; name: string }) {
		askTag = tag;
		askOpen = true;
	}
	/**
	 * Теги — три бегущие строки; каждая продублирована, чтобы лента шла без шва. Копия
	 * (aria-hidden) — только после загрузки: в HTML её 45 ссылок зря, а до конца круга (60 с)
	 * страница давно ожила.
	 */
	let mounted = $state(false);
	onMount(() => (mounted = true));
	const tagRows = $derived(
		[0, 1, 2].map((r) => data.themes.slice(0, 45).filter((_, i) => i % 3 === r))
	);
	let paused = $state(false);
	$effect(() => {
		if (spots.length < 2 || paused) return;
		if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
		const t = setInterval(() => (active = (active + 1) % spots.length), 6500);
		return () => clearInterval(t);
	});
</script>

<Seo
	title="Фильмы, сериалы, книги и игры"
	description="Кассандра — каталог фильмов, сериалов, книг и игр: оценки, рецензии, коллекции и обсуждения, привязанные к произведениям."
/>

{#snippet head(id: string, title: string, href?: string, more = 'Все', n = '')}
	<div class="mb-5 flex items-end justify-between gap-4 lg:mb-7">
		<h2 {id} class="flex items-baseline gap-3 text-2xl font-bold tracking-tight lg:text-4xl">
			{#if n}<span class="kicker">{n}</span>{/if}{title}
		</h2>
		{#if href}
			<a {href} class="more">{more}<span class="more-arrow" aria-hidden="true">→</span></a>
		{/if}
	</div>
{/snippet}

<section
	class="relative mx-[calc(50%-50cqw)] -mt-[5.5rem] mb-10 flex min-h-[28rem] w-[100cqw] flex-col justify-end pt-[8rem] pb-8 sm:min-h-[70vh] sm:justify-center sm:pb-12"
>
	<!-- «Кассандра» Эвелин де Морган в авторской неоновой гамме — она даёт глубину, которой
	     нет у плоской перекраски. Чуть приглушена по насыщенности, чтобы не спорить с
	     оранжевым акцентом. Слой выше самого блока — картина продолжается за «Подборками»
	     и только там гаснет в фон сайта.
	     Файл обрезан по верхние 62% холста — видна всё равно только эта часть, зато пикселей
	     хватает на широкий экран без апскейла, и размытие больше не нужно.
	     AVIF с webp-запаской: то же разрешение почти без потерь и вдвое легче. -->
	<div
		class="hero-bg pointer-events-none absolute inset-x-0 top-0 -z-10 h-[170%] overflow-hidden sm:h-[125%]"
	>
		<!-- Широкий экран — свой кадр той же картины 1536×920 (от рук до складок платья, пропорции экрана):
		     ложится во всю ширину почти без обрезки, поэтому при любой ширине видны руки и фигура и нет
		     пустого тёмного поля. На большом экране — не шире 150vh («отдалена»), прижата
		     к правому краю, слева (под текстом) уходит в темноту. Яркость и насыщенность широкого кадра «запечены» в файл:
		     CSS-фильтр вместе с маской Chrome рисовал кусками — «битые» квадраты. Телефон — весь верх холста во всю ширину, чуть крупнее. -->
		<picture
			class="hero-art relative block aspect-[1536/1706] w-full [mask-image:linear-gradient(to_bottom,#000_65%,transparent_100%)] sm:aspect-auto sm:h-[90%] sm:w-full sm:[mask-image:linear-gradient(to_bottom,#000_65%,transparent_100%)] xl:ml-auto xl:w-[min(100%,130vh)] xl:[mask-image:linear-gradient(to_bottom,#000_65%,transparent_100%),linear-gradient(to_right,rgba(0,0,0,0.25)_0%,#000_25%)] xl:[mask-composite:intersect]"
		>
			<source media="(min-width: 40rem)" type="image/avif" srcset="/cassandra-wide.avif" />
			<source media="(min-width: 40rem)" type="image/webp" srcset="/cassandra-wide.webp" />
			<source
				type="image/avif"
				srcset="/cassandra-820.avif 820w, /cassandra.avif 1536w"
				sizes="100vw"
			/>
			<source
				type="image/webp"
				srcset="/cassandra-820.webp 820w, /cassandra.webp 1536w"
				sizes="100vw"
			/>
			<img
				src="/cassandra.webp"
				alt=""
				aria-hidden="true"
				fetchpriority="high"
				class="size-full origin-top scale-110 object-cover object-top brightness-[0.88] saturate-[0.78] sm:scale-100 sm:object-[50%_75%] sm:filter-none"
			/>
		</picture>
		<!-- Ночная гамма: тёплый полупрозрачный слой поверх картины. Не CSS-фильтр sepia — он на
		     увеличенной картине давал «поплывшие» квадраты в Chrome. -->
		<div class="absolute inset-0 bg-[rgba(60,32,4,0.24)]"></div>
		<!-- Затемнение сверху под шапкой: меню над картиной читается, а сама картина ниже не
		     темнеет — золотая середина между «видно меню» и «видно Кассандру». -->
		<div
			class="absolute inset-x-0 top-0 h-40 bg-[linear-gradient(to_bottom,rgba(12,10,7,0.45)_0%,rgba(12,10,7,0.15)_55%,transparent_100%)]"
		></div>
		<!-- Затемнение вниз: к «Подборкам» от картины остаётся лишь тёмный отсвет. -->
		<div
			class="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(12,10,7,0.15)_0%,rgba(12,10,7,0.4)_42%,rgba(12,10,7,0.85)_62%,rgba(12,10,7,0.97)_82%,#0c0a07_100%)] sm:bg-[linear-gradient(to_bottom,transparent_0%,rgba(12,10,7,0.1)_50%,rgba(12,10,7,0.6)_72%,rgba(12,10,7,0.95)_88%,#0c0a07_100%)]"
		></div>
		<!-- Подложка под текстом: на широком экране слева (арт по краям остаётся виден), на узком
		     текст лежит прямо на картине — там она затемняется целиком, иначе подзаголовок
		     попадал на светлое лицо и не читался. -->
		<div
			class="absolute inset-0 bg-[linear-gradient(to_bottom,rgba(12,10,7,0.15)_0%,rgba(12,10,7,0.3)_45%,rgba(12,10,7,0.8)_75%,rgba(12,10,7,0.9)_100%)] sm:bg-[linear-gradient(to_right,rgba(12,10,7,0.72)_0%,rgba(12,10,7,0.42)_28%,transparent_50%)]"
		></div>
	</div>

	<!-- Сдвиг вниз — translate: отступ при justify-center делился пополам и почти не двигал блок. -->
	<div class="relative z-20 mx-auto w-full max-w-[150rem] px-4 sm:translate-y-14 lg:px-8 2xl:px-12">
		<!-- Та же ширина, что у блоков ниже (.v2): на широком экране поиск не уезжает влево. -->
		<div class="mx-auto max-w-[96rem]">
			<!-- На телефоне заголовок и подзаголовок не показываем (картина и поиск важнее), но h1
			     остаётся для поиска и чтения с экрана. -->
			<h1
				class="sr-only max-w-2xl text-4xl leading-[1.05] font-black tracking-[-0.02em] text-balance drop-shadow-[0_2px_12px_rgba(12,10,7,0.6)] sm:not-sr-only sm:text-5xl lg:text-6xl"
			>
				Всё, что смотрят, читают и проходят
			</h1>
			<!-- Одна строка: разделы каталога и так названы чипами под поиском, здесь — только то,
		     чего в них нет: оценки, рецензии и связь книги с экранизацией. -->
			<p
				class="mt-4 hidden max-w-lg text-base-content/70 drop-shadow-[0_1px_8px_rgba(12,10,7,0.8)] sm:block sm:text-lg"
			>
				Оценки, рецензии и обсуждения — от книги до её экранизации.
			</p>
			<!-- Поиск — единственная стеклянная плашка на картине: пилюля «поле + кнопка»,
		     чипы под ней задают, где искать, и подсказки приходят прямо на наборе. -->
			<div class="mt-7"><HeroSearch /></div>
		</div>
	</div>
</section>

<div class="v2">
	<!-- Афиша: каждый раздел по очереди — большой кадр с размытым фоном. -->
	{#if spots.length}
		<section
			class="block-gap"
			aria-label="Афиша"
			onmouseenter={() => (paused = true)}
			onmouseleave={() => (paused = false)}
			onfocusin={() => (paused = true)}
			onfocusout={() => (paused = false)}
		>
			<div class="spot">
				<!-- Фон — только текущий кадр, предыдущий (затухает) и следующий (заранее): все 15
				     лежат в одном месте экрана, и loading="lazy" грузил бы их все сразу. -->
				{#each spots as { entity }, i (entity.slug)}
					{@const d = (i - active + spots.length) % spots.length}
					{#if d <= 1 || d === spots.length - 1}<img
							class="spot-bg"
							class:on={i === active}
							src={entity.cover_url ? imageAt(entity.cover_url, 185) : undefined}
							alt=""
							aria-hidden="true"
							loading={i === active ? 'eager' : 'lazy'}
						/>{/if}
				{/each}
				{#key active}
					{@const s = spots[active]}
					<a href={entityHref(s.entity)} class="spot-link">
						<span class="spot-text">
							<span class="spot-kicker">{s.kind} · {s.n + 1}/{s.of}</span>
							<span class="spot-title">{s.entity.title}</span>
							<span class="spot-meta">
								{#if s.rating}<span class="chart-rating">{s.rating.toFixed(1)}</span>{/if}
								{#if s.entity.release_date}<span>{s.entity.release_date.slice(0, 4)}</span>{/if}
							</span>
							<span class="spot-cta">Открыть <span aria-hidden="true">→</span></span>
						</span>
						<span class="spot-poster">
							<Poster
								title={s.entity.title}
								kind={s.entity.kind}
								coverUrl={s.entity.cover_url}
								sizes="(min-width: 48rem) 13rem, 5.5rem"
								eager
							/>
						</span>
					</a>
				{/key}
				<div class="spot-tabs" role="tablist" aria-label="Разделы афиши">
					{#each spotKinds as k (k)}
						{@const on = spots[active]?.kind === k}
						<button
							type="button"
							role="tab"
							aria-selected={on}
							class:on
							class:run={on && !paused}
							onclick={() =>
								(active = Math.max(
									0,
									spots.findIndex((x) => x.kind === k && x.n === spots[active]?.n),
									spots.findIndex((x) => x.kind === k)
								))}
							><span>{k}</span>{#key active}<i aria-hidden="true"></i>{/key}</button
						>
					{/each}
				</div>
			</div>
		</section>
	{/if}

	<!-- «Читаю»: начатые книги — только в браузере, из списка на устройстве. -->
	<ReadingNow {head} />

	<!-- Разделы: бенто. В плитке — главная работа раздела на весь блок. -->
	{#if tiles.length}
		<section class="block-gap" aria-labelledby="v2-kinds">
			{@render head('v2-kinds', 'Разделы', undefined, 'Все', '01')}
			<ul class="bento" aria-label="Разделы">
				{#each tiles as tile, i (tile.slug)}
					<li class:big={i === 0}>
						<a href="/{tile.slug}" class="tile group" style="--glow: var(--k{i % 5})">
							<span class="tile-text">
								<span class="tile-title">{tile.title}</span>
								<span class="tile-count">{count(tile.total, tile.words)}</span>
								{#if tile.kind === 'movie' && data.archive}
									<span class="tile-archive"
										>+ {count(data.archive, ['фильм', 'фильма', 'фильмов'])} в архиве</span
									>
								{/if}
							</span>
							<span class="tile-go" aria-hidden="true">→</span>
							{#if tile.kind !== 'painting' && tile.wall.length >= 3}
								<span class="tile-wall" aria-hidden="true">
									{#each [...tile.wall, ...tile.wall].slice(0, 6) as e, w (w)}
										<img
											src={e.cover_url ? imageAt(e.cover_url, 185) : undefined}
											alt=""
											loading="lazy"
											decoding="async"
											style="--w:{w}"
										/>
									{/each}
								</span>
							{:else if tile.covers[0]}
								<img
									class="tile-img"
									src={imageAt(tile.covers[0].cover_url ?? '', 500)}
									srcset={widthSet(tile.covers[0].cover_url, [330, 500, 960])}
									sizes="(min-width: 48rem) 33vw, 50vw"
									alt=""
									aria-hidden="true"
									loading="lazy"
								/>
							{/if}
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- Жанры: плитки на всю ширину, у каждой — «✦ ИИ» (обсудить жанр); ниже — теги лентой. -->
	{#if data.genres.length}
		<section class="block-gap offscreen" aria-labelledby="v2-genres">
			{@render head('v2-genres', 'Жанры и темы', '/genres', 'Все жанры', '02')}
			<div class="genres-wrap">
				<div class="ai">
					<span class="ai-orb" aria-hidden="true"></span>
					<span class="ai-badge">✦ ИИ</span>
					<h3 class="ai-title">Спросите ИИ о жанре или теме</h3>
					<p class="ai-text">Расскажет, с чего начать, и ответит на вопросы.</p>
					<div class="ai-chips">
						{#each askTags as tag (tag.slug)}
							{#if session.status === 'guest'}
								<a href={loginUrl(page.url)} class="ai-chip" class:theme={tag.kind === 'tag'}
									>{#if tag.kind === 'tag'}<span>#</span>{/if}{cap(tag.name)}</a
								>
							{:else}
								<button
									type="button"
									class="ai-chip"
									class:theme={tag.kind === 'tag'}
									onclick={() => ask(tag)}
									>{#if tag.kind === 'tag'}<span>#</span>{/if}{cap(tag.name)}</button
								>
							{/if}
						{/each}
					</div>
					{#if session.status === 'guest'}
						<p class="ai-note">Чтобы спросить ИИ, войдите.</p>
					{/if}
				</div>
				<ul class="genres" aria-label="Жанры">
					{#each data.genres.slice(0, 10) as { tag, kind, count: total } (tag.slug + kind)}
						<li>
							<a
								href="/tags/{tag.slug}?kind={kindByApi(kind).slug}"
								class="genre"
								style="--glow: var(--k{['movie', 'series', 'book', 'game', 'painting'].indexOf(
									kind
								) % 5})"
							>
								<span class="genre-kind">{kindByApi(kind).title}</span>
								<span class="genre-name">{cap(tag.name)}</span>
								<span class="genre-count">{total}</span>
							</a>
						</li>
					{/each}
				</ul>
			</div>
			{#if data.themes.length}
				<div class="marquee" aria-label="Популярные теги">
					{#each tagRows as row, r (r)}
						<ul
							class="marquee-row"
							style="--dur:{60 + r * 15}s; --dir:{r % 2 ? 'reverse' : 'normal'}"
						>
							{#each mounted ? [...row, ...row] : row as tag, i (tag.slug + i)}
								<li aria-hidden={i >= row.length}>
									<a href="/tags/{tag.slug}" class="tag" tabindex={i >= row.length ? -1 : 0}
										><span>#</span>{tag.name}</a
									>
								</li>
							{/each}
						</ul>
					{/each}
				</div>
			{/if}
		</section>
	{/if}

	<!-- Подборки: компактно — стопка обложек слева, текст справа. -->
	{#if featured.length}
		<section class="block-gap offscreen" aria-labelledby="v2-featured">
			{@render head('v2-featured', 'Подборки', '/collections', 'Все', '03')}
			<ul class="cols-3" aria-label="Подборки">
				{#each featured as collection (collection.href)}
					<li>
						<a href={collection.href} class="coll group">
							<span class="coll-stack" aria-hidden="true">
								{#each collection.preview.slice(0, 3) as entity, c (c)}
									<span class="coll-card" style="--c:{c}">
										<Poster
											title={entity.title}
											kind={asKind(entity.kind) ?? 'movie'}
											coverUrl={entity.cover_url}
											thumb
											small
										/>
									</span>
								{/each}
							</span>
							<span class="min-w-0">
								<span class="coll-title">{collection.title}</span>
								{#if collection.description}<span class="coll-desc">{collection.description}</span
									>{/if}
							</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<ContinueStrip />

	<!-- Чарт: номер, обложка, название — строками. Читается быстрее стены постеров. -->
	{#if picks.length}
		<section class="block-gap offscreen" aria-labelledby="v2-now">
			{@render head('v2-now', 'Актуальное', undefined, 'Все', '04')}
			<ol class="chart">
				{#each picks as { entity, kind }, n (entity.slug)}
					{@const rating = entity.rating}
					<li>
						<a href={entityHref(entity)} class="chart-row group">
							<span class="chart-n">{String(n + 1).padStart(2, '0')}</span>
							<span class="chart-cover">
								<Poster
									title={entity.title}
									kind={entity.kind}
									coverUrl={entity.cover_url}
									thumb
									small
								/>
							</span>
							<span class="min-w-0 flex-1">
								<span class="chart-title">{entity.title}</span>
								<span class="chart-kind">{kind}</span>
							</span>
							{#if rating}<span class="chart-rating">{rating.toFixed(1)}</span>{/if}
						</a>
					</li>
				{/each}
			</ol>
		</section>
	{/if}

	<!-- Люди: портреты карточками — сначала те, у кого есть фото; ч/б, на наведении цвет. -->
	{#if faces.length}
		<section class="block-gap offscreen" aria-labelledby="v2-people">
			{@render head('v2-people', 'Люди', '/people', 'Все люди', '05')}
			<ul class="faces" aria-label="Популярные люди">
				{#each faces as person (person.slug)}
					<li>
						<a href="/people/{person.slug}" class="face">
							<span class="face-photo">
								{#if person.photo_url}
									<img
										src={imageAt(person.photo_url, 185)}
										alt=""
										loading="lazy"
										decoding="async"
									/>
								{:else}
									<PersonAvatar name={person.full_name} photoUrl={null} size="xl" />
								{/if}
							</span>
							<span class="face-name">{person.full_name}</span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- Каналы: карточки в ряд — значок, название, участники и живость. -->
	{#if data.rooms.length}
		<section class="block-gap offscreen" aria-labelledby="v2-rooms">
			{@render head('v2-rooms', 'Каналы', '/chat', 'Все каналы', '06')}
			<ul class="channels">
				{#each data.rooms as room, i (room.slug)}
					<li>
						<a href="/chat" class="channel" style="--glow: var(--k{(i + 1) % 5})">
							<RoomIcon
								meta={{ room: `room:${room.slug}`, title: room.title, href: '/chat', image: null }}
								size="size-12"
							/>
							<span class="channel-title">{room.title}</span>
							<span class="channel-meta">
								{count(room.members_count, ['участник', 'участника', 'участников'])}
							</span>
							{#if activityLabel(room)}
								<span class="channel-live"><i aria-hidden="true"></i>{activityLabel(room)}</span>
							{/if}
							<span class="channel-go">Войти <span aria-hidden="true">→</span></span>
						</a>
					</li>
				{/each}
			</ul>
		</section>
	{/if}

	<!-- Студии: логотипы на светлых плашках (почти все — тёмные на прозрачном), имя и число работ. -->
	{#if data.studios.length}
		<section class="block-gap offscreen" aria-labelledby="v2-studios">
			{@render head('v2-studios', 'Студии', '/studios', 'Все студии', '07')}
			<ul class="studios">
				{#each data.studios as studio (studio.slug)}
					<li><StudioCard {studio} /></li>
				{/each}
			</ul>
		</section>
	{/if}
</div>

<!-- Чат ИИ — отдельным куском кода, только когда спросили: гостю и большинству не нужен. -->
{#if askTag}
	{#await import('#lib/components/tutor/TutorDrawer.svelte') then { default: TutorDrawer }}
		<TutorDrawer bind:open={askOpen} slug={askTag.slug} target="tag" title={askTag.name} />
	{/await}
{/if}

<style>
	/* Низ слоя с картиной растворяется в фоне страницы: сплошной тёмный край давал ступеньку
	   на стыке с цветными отсветами фона. */
	.hero-bg {
		-webkit-mask-image: linear-gradient(to bottom, #000 55%, transparent 100%);
		mask-image: linear-gradient(to bottom, #000 55%, transparent 100%);
	}
	/* Как в v1: картина не во всю ширину — левый край растушёван, без шва с фоном. */
	@media (min-width: 40rem) {
		.hero-art {
			-webkit-mask-image: linear-gradient(to right, transparent 0, #000 9%);
			mask-image: linear-gradient(to right, transparent 0, #000 9%);
		}
	}
	.v2 {
		min-width: 0;
		overflow-x: clip;
		max-width: 96rem;
		margin-inline: auto;
		--k0: oklch(70% 0.17 45);
		--k1: oklch(68% 0.15 290);
		--k2: oklch(72% 0.12 160);
		--k3: oklch(70% 0.15 230);
		--k4: oklch(75% 0.13 85);
	}
	.block-gap {
		margin-bottom: clamp(3.5rem, 6vw, 6rem);
	}

	/* «Все …»: капсула со стеклом и стрелкой в кружке; на наведении — оранжевая. */
	.more {
		display: inline-flex;
		flex-shrink: 0;
		align-items: center;
		gap: 0.625rem;
		border-radius: 999px;
		padding: 0.3125rem 0.3125rem 0.3125rem 1rem;
		font-size: 0.875rem;
		font-weight: 600;
		white-space: nowrap;
		color: color-mix(in oklch, var(--color-base-content) 80%, transparent);
		background: rgb(255 255 255 / 0.05);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.1);
		backdrop-filter: blur(8px);
		transition:
			color 0.2s,
			background 0.2s,
			box-shadow 0.2s;
	}
	.more-arrow {
		display: grid;
		place-items: center;
		width: 1.75rem;
		height: 1.75rem;
		border-radius: 50%;
		background: rgb(255 255 255 / 0.08);
		transition:
			transform 0.25s cubic-bezier(0.2, 0.7, 0.2, 1),
			background 0.2s,
			color 0.2s;
	}
	.more:hover {
		color: var(--color-base-content);
		background: color-mix(in oklch, var(--color-primary) 12%, transparent);
		box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--color-primary) 55%, transparent);
	}
	.more:hover .more-arrow {
		background: var(--color-primary);
		color: var(--color-primary-content);
		transform: translateX(2px);
	}
	.kicker {
		font-family: Georgia, 'Times New Roman', serif;
		font-style: italic;
		font-weight: 400;
		font-size: 0.55em;
		color: var(--color-primary);
	}

	/* Афиша: размытая обложка во всю ширину, резкий постер справа, засечный заголовок. */
	.spot {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		border-radius: 2rem;
		background: var(--color-base-200);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08);
	}
	.spot-bg {
		position: absolute;
		inset: -10%;
		z-index: -2;
		width: 120%;
		height: 120%;
		object-fit: cover;
		filter: blur(56px) saturate(1.35) brightness(0.55);
		opacity: 0;
		transform: scale(1.05);
		transition:
			opacity 1.2s ease,
			transform 7s linear;
		/* Свой слой: размытие считается один раз, плавное приближение и смена — на видеокарте. */
		will-change: transform, opacity;
	}
	.spot-bg.on {
		opacity: 1;
		transform: scale(1.2);
	}
	.spot::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background:
			linear-gradient(to right, rgb(11 9 6 / 0.85), rgb(11 9 6 / 0.15) 75%),
			radial-gradient(rgb(255 255 255 / 0.05) 1px, transparent 1px) 0 0 / 4px 4px;
	}
	.spot-link {
		display: grid;
		grid-template-columns: 1fr auto;
		align-items: center;
		gap: 2rem;
		min-height: 24rem;
		padding: clamp(1.5rem, 4vw, 3.5rem);
		padding-bottom: 5rem;
	}
	.spot-text {
		display: flex;
		flex-direction: column;
		gap: 1rem;
		max-width: 44rem;
		animation: rise 0.7s cubic-bezier(0.2, 0.7, 0.2, 1) both;
	}
	.spot-kicker {
		font-size: 0.75rem;
		font-weight: 600;
		letter-spacing: 0.3em;
		text-transform: uppercase;
		color: var(--color-primary);
	}
	.spot-title {
		font-family: Georgia, 'Times New Roman', serif;
		font-size: clamp(2.25rem, 5.5vw, 5rem);
		line-height: 0.98;
		letter-spacing: -0.03em;
		text-wrap: balance;
	}
	.spot-meta {
		display: flex;
		align-items: center;
		gap: 0.75rem;
		color: color-mix(in oklch, var(--color-base-content) 65%, transparent);
	}
	.spot-cta {
		align-self: flex-start;
		border-radius: 999px;
		background: var(--color-base-content);
		color: var(--color-base-100);
		padding: 0.625rem 1.25rem;
		font-weight: 600;
		transition: transform 0.2s;
	}
	.spot-link:hover .spot-cta {
		transform: translateX(4px);
	}
	.spot-poster {
		width: clamp(7rem, 15vw, 13rem);
		overflow: hidden;
		border-radius: 1rem;
		box-shadow: 0 30px 60px -10px rgb(0 0 0 / 0.7);
		animation: tilt 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) both;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translateY(16px);
		}
	}
	@keyframes tilt {
		from {
			opacity: 0;
			transform: rotate(8deg) translateY(30px) scale(0.92);
		}
		to {
			transform: rotate(3deg);
		}
	}
	/* Вкладки разделов внизу: полоска заполняется, пока висит кадр. */
	.spot-tabs {
		position: absolute;
		inset-inline: clamp(1.5rem, 4vw, 3.5rem);
		bottom: 1.5rem;
		display: flex;
		gap: 1.25rem;
		overflow-x: auto;
		scrollbar-width: none;
	}
	.spot-tabs button {
		flex: 1 1 0;
		min-width: 4.5rem;
		text-align: left;
		font-size: 0.8125rem;
		color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
		transition: color 0.2s;
	}
	.spot-tabs button:hover,
	.spot-tabs button.on {
		color: var(--color-base-content);
	}
	.spot-tabs i {
		position: relative;
		display: block;
		height: 2px;
		margin-top: 0.5rem;
		overflow: hidden;
		border-radius: 2px;
		background: rgb(255 255 255 / 0.15);
	}
	.spot-tabs i::after {
		content: '';
		position: absolute;
		inset: 0;
		background: var(--color-primary);
		transform: scaleX(0);
		transform-origin: left;
	}
	.spot-tabs .on i::after {
		transform: scaleX(1);
	}
	.spot-tabs .run i::after {
		animation: fill 6.5s linear both;
	}
	@keyframes fill {
		from {
			transform: scaleX(0);
		}
	}
	@media (max-width: 40rem) {
		.spot-link {
			grid-template-columns: 1fr;
		}
		.spot-poster {
			display: none;
		}
	}

	/* Бенто: на телефоне две колонки, на широком — четыре; «Фильмы» — 2×2. */
	.bento {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		grid-auto-rows: 11rem;
		gap: 0.75rem;
	}
	.bento > li.big {
		grid-column: span 2;
		grid-row: span 2;
	}
	@media (min-width: 64rem) {
		.bento {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			grid-auto-rows: 14rem;
			gap: 1rem;
		}
	}
	.tile {
		position: relative;
		isolation: isolate;
		display: flex;
		height: 100%;
		overflow: hidden;
		border-radius: 1.5rem;
		padding: 1.5rem;
		background:
			radial-gradient(
				110% 120% at 100% 100%,
				color-mix(in oklch, var(--glow) 28%, transparent),
				transparent 62%
			),
			var(--color-base-200);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06);
		transition:
			transform 0.3s cubic-bezier(0.2, 0.7, 0.2, 1),
			box-shadow 0.3s;
	}
	.tile:hover {
		transform: translateY(-3px);
		box-shadow:
			inset 0 0 0 1px color-mix(in oklch, var(--glow) 55%, transparent),
			0 20px 40px -20px color-mix(in oklch, var(--glow) 50%, transparent);
	}
	.tile-text {
		position: relative;
		z-index: 2;
		margin-top: auto;
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
	}
	.tile-title {
		font-size: 1.375rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		line-height: 1.1;
	}
	.big .tile-title {
		font-size: clamp(2rem, 3.5vw, 3.25rem);
	}
	.tile-count {
		font-size: 0.875rem;
		color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
		font-variant-numeric: tabular-nums;
	}
	.tile-archive {
		align-self: flex-start;
		margin-top: 0.25rem;
		border-radius: 999px;
		padding: 0.125rem 0.625rem;
		font-size: 0.75rem;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		background: color-mix(in oklch, var(--glow) 22%, rgb(11 9 6 / 0.6));
		box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--glow) 45%, transparent);
	}
	.tile-go {
		position: absolute;
		z-index: 2;
		right: 1.5rem;
		bottom: 1.5rem;
		color: var(--glow);
		font-size: 1.25rem;
		opacity: 0;
		transform: translateX(-6px);
		transition: 0.25s;
	}
	.tile:hover .tile-go {
		opacity: 1;
		transform: none;
	}
	/* Картинка плитки — самая популярная работа раздела на весь блок; текст на затемнении. */
	.tile-img {
		position: absolute;
		inset: 0;
		z-index: -2;
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 22%;
		filter: saturate(0.9);
		transition:
			transform 0.8s cubic-bezier(0.2, 0.7, 0.2, 1),
			filter 0.4s;
	}
	.tile:hover .tile-img {
		transform: scale(1.06);
		filter: saturate(1.1);
	}
	/* Мозаика обложек: наклонная сетка 3×2, колонки сдвинуты по высоте — как стена афиш. */
	.tile-wall {
		position: absolute;
		inset: -20% -15%;
		z-index: -2;
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: 0.6rem;
		align-content: center;
		transform: rotate(-10deg);
		filter: saturate(0.85) brightness(0.8);
		transition:
			transform 0.9s cubic-bezier(0.2, 0.7, 0.2, 1),
			filter 0.4s;
	}
	.tile-wall img {
		width: 100%;
		aspect-ratio: 2 / 3;
		object-fit: cover;
		border-radius: 0.75rem;
		box-shadow: 0 10px 30px rgb(0 0 0 / 0.5);
	}
	.tile-wall img:nth-child(3n + 2) {
		transform: translateY(-22%);
	}
	.tile:hover .tile-wall {
		transform: rotate(-8deg) scale(1.05);
		filter: saturate(1.05) brightness(0.9);
	}
	.tile::after {
		content: '';
		position: absolute;
		inset: 0;
		z-index: -1;
		background:
			linear-gradient(to top, rgb(11 9 6 / 0.92), rgb(11 9 6 / 0.35) 55%, rgb(11 9 6 / 0.1)),
			linear-gradient(
				to top right,
				color-mix(in oklch, var(--glow) 35%, transparent),
				transparent 60%
			);
	}

	/* Чарт: две колонки на широком экране, строки с номером. */
	.chart {
		display: grid;
		/* Одна колонка не шире экрана: длинное название в строку не распирает страницу. */
		grid-template-columns: minmax(0, 1fr);
		gap: 0.25rem 2.5rem;
	}
	@media (min-width: 48rem) {
		.chart {
			grid-template-columns: repeat(2, minmax(0, 1fr));
			grid-auto-flow: column;
			grid-template-rows: repeat(5, auto);
		}
	}
	.chart-row {
		display: flex;
		align-items: center;
		gap: 1rem;
		border-radius: 1rem;
		padding: 0.5rem 0.75rem 0.5rem 0.5rem;
		border-bottom: 1px solid rgb(255 255 255 / 0.05);
		transition: background 0.2s;
	}
	.chart-row:hover {
		background: color-mix(in oklch, var(--color-base-200) 80%, transparent);
	}
	.chart-n {
		width: 2.25rem;
		font-size: 1.5rem;
		font-weight: 800;
		font-variant-numeric: tabular-nums;
		color: color-mix(in oklch, var(--color-base-content) 55%, transparent);
		transition: color 0.2s;
	}
	.chart-row:hover .chart-n {
		color: var(--color-primary);
	}
	.chart-cover {
		width: 3rem;
		flex-shrink: 0;
		overflow: hidden;
		border-radius: 0.5rem;
	}
	.chart-title {
		display: block;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
		font-weight: 600;
		font-size: 1rem;
	}
	.chart-row:hover .chart-title {
		color: var(--color-primary);
	}
	.chart-kind {
		display: block;
		font-size: 0.8125rem;
		color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
	}
	.chart-rating {
		border-radius: 999px;
		background: color-mix(in oklch, var(--color-success) 15%, transparent);
		color: var(--color-success);
		padding: 0.125rem 0.625rem;
		font-size: 0.875rem;
		font-weight: 700;
		font-variant-numeric: tabular-nums;
	}

	/* Жанры: слева — «Спросите ИИ о жанре», справа — плитки. */
	.genres-wrap {
		display: grid;
		/* Одна колонка не шире экрана: длинное название в строку не распирает страницу. */
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
	}
	@media (min-width: 64rem) {
		.genres-wrap {
			grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
		}
	}
	.ai {
		position: relative;
		isolation: isolate;
		overflow: hidden;
		display: flex;
		flex-direction: column;
		gap: 0.875rem;
		border-radius: 1.5rem;
		padding: clamp(1.5rem, 3vw, 2.25rem);
		background:
			radial-gradient(120% 90% at 0% 0%, oklch(45% 0.16 290 / 0.55), transparent 60%),
			radial-gradient(90% 80% at 100% 100%, oklch(55% 0.17 45 / 0.4), transparent 60%),
			var(--color-base-200);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.08);
	}
	.ai-orb {
		position: absolute;
		z-index: -1;
		top: -4rem;
		right: -4rem;
		width: 14rem;
		height: 14rem;
		border-radius: 50%;
		background: conic-gradient(
			from 0deg,
			oklch(70% 0.17 45),
			oklch(68% 0.15 290),
			oklch(70% 0.15 230),
			oklch(70% 0.17 45)
		);
		filter: blur(48px);
		opacity: 0.45;
		animation: spin 14s linear infinite;
		/* Размытие считается один раз в отдельном слое, крутит его видеокарта — без перерисовки
		   blur(48px) на каждом кадре. */
		will-change: transform;
	}
	@keyframes spin {
		to {
			transform: rotate(1turn);
		}
	}
	.ai-badge {
		align-self: flex-start;
		border-radius: 999px;
		padding: 0.25rem 0.75rem;
		font-size: 0.75rem;
		font-weight: 700;
		letter-spacing: 0.1em;
		background: rgb(255 255 255 / 0.1);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.15);
	}
	.ai-title {
		font-family: Georgia, 'Times New Roman', serif;
		font-size: clamp(1.375rem, 2vw, 1.75rem);
		line-height: 1.05;
		letter-spacing: -0.02em;
	}
	.ai-text,
	.ai-note {
		font-size: 0.9375rem;
		color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
	}
	.ai-note {
		font-size: 0.8125rem;
	}
	.ai-chips {
		display: flex;
		flex-wrap: wrap;
		gap: 0.375rem;
		padding-top: 0.25rem;
	}
	.ai-chip {
		border-radius: 999px;
		padding: 0.375rem 0.75rem;
		font-size: 0.8125rem;
		font-weight: 600;
		background: rgb(255 255 255 / 0.08);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.12);
		transition:
			background 0.2s,
			transform 0.2s;
	}
	/* Тема — не жанр: с решёткой и тише, как теги в ленте ниже. */
	.ai-chip.theme {
		font-weight: 500;
		background: transparent;
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.1);
		color: color-mix(in oklch, var(--color-base-content) 75%, transparent);
	}
	.ai-chip.theme span {
		margin-right: 0.125rem;
		color: var(--color-primary);
	}
	.ai-chip:hover {
		background: var(--color-base-content);
		color: var(--color-base-100);
		transform: translateY(-2px);
	}
	.genres {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	@media (min-width: 48rem) {
		.genres {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
		/* Три в ряд — девять плиток (ровно 3×3); на телефоне по две — все десять. */
		.genres > li:nth-child(n + 10) {
			display: none;
		}
	}
	.genre {
		display: flex;
		flex-direction: column;
		gap: 0.25rem;
		height: 100%;
		min-height: 7.5rem;
		border-radius: 1.25rem;
		padding: 1rem 1.25rem;
		background:
			radial-gradient(
				120% 120% at 100% 0%,
				color-mix(in oklch, var(--glow) 22%, transparent),
				transparent 60%
			),
			var(--color-base-200);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06);
		transition:
			transform 0.25s,
			box-shadow 0.25s;
	}
	.genre:hover {
		transform: translateY(-3px);
		box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--glow) 60%, transparent);
	}
	.genre-kind {
		font-size: 0.6875rem;
		font-weight: 600;
		letter-spacing: 0.15em;
		text-transform: uppercase;
		color: var(--glow);
	}
	.genre-name {
		overflow-wrap: anywhere;
		hyphens: auto;
		font-size: clamp(1rem, 1.3vw, 1.125rem);
		font-weight: 700;
		line-height: 1.2;
	}
	.genre-count {
		margin-top: auto;
		font-size: 0.8125rem;
		color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
	}
	/* Теги: три бегущие строки навстречу друг другу, края гаснут; наведение — пауза. */
	.marquee {
		display: grid;
		gap: 0.625rem;
		margin-top: 2rem;
		overflow: hidden;
		mask-image: linear-gradient(to right, transparent, #000 8%, #000 92%, transparent);
	}
	.marquee-row {
		display: flex;
		gap: 0.625rem;
		width: max-content;
		animation: run var(--dur) linear infinite;
		animation-direction: var(--dir);
		will-change: transform;
	}
	.marquee:hover .marquee-row,
	.marquee:focus-within .marquee-row {
		animation-play-state: paused;
	}
	@keyframes run {
		to {
			transform: translateX(calc(-50% - 0.3125rem));
		}
	}
	.tag {
		display: block;
		white-space: nowrap;
		border-radius: 999px;
		padding: 0.5rem 1rem;
		font-size: 0.875rem;
		font-weight: 500;
		background: var(--color-base-200);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06);
		color: color-mix(in oklch, var(--color-base-content) 75%, transparent);
		transition:
			color 0.2s,
			box-shadow 0.2s;
	}
	.tag span {
		margin-right: 0.125rem;
		color: var(--color-primary);
		opacity: 0.6;
	}
	.tag:hover {
		color: var(--color-base-content);
		box-shadow: inset 0 0 0 1px var(--color-primary);
	}

	/* Подборки: компактные карточки, на широком — три в ряд. */
	.cols-3 {
		display: grid;
		/* Одна колонка не шире экрана: длинное название в строку не распирает страницу. */
		grid-template-columns: minmax(0, 1fr);
		gap: 1rem;
	}
	@media (min-width: 48rem) {
		.cols-3 {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
	@media (min-width: 80rem) {
		.cols-3 {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	.coll {
		display: flex;
		align-items: center;
		gap: 1.5rem;
		height: 100%;
		border-radius: 1.5rem;
		padding: 1.25rem 1.5rem 1.25rem 1.25rem;
		background: var(--color-base-200);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06);
		transition:
			transform 0.3s,
			box-shadow 0.3s;
	}
	.coll:hover {
		transform: translateY(-3px);
		box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--color-primary) 45%, transparent);
	}
	.coll-stack {
		position: relative;
		width: 5.5rem;
		height: 8rem;
		flex-shrink: 0;
	}
	.coll-card {
		position: absolute;
		top: 0;
		left: 0;
		width: 4rem;
		overflow: hidden;
		border-radius: 0.5rem;
		box-shadow: 0 8px 20px rgb(0 0 0 / 0.45);
		transform: translate(calc(var(--c) * 0.75rem), calc(var(--c) * 0.5rem));
		z-index: calc(3 - var(--c));
		transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1);
	}
	.coll:hover .coll-card {
		transform: translate(calc(var(--c) * 1.1rem), calc(var(--c) * 0.35rem))
			rotate(calc(var(--c) * 4deg));
	}
	.coll-title {
		display: block;
		font-size: 1.125rem;
		font-weight: 700;
		line-height: 1.25;
	}
	.coll:hover .coll-title {
		color: var(--color-primary);
	}
	.coll-desc {
		display: -webkit-box;
		margin-top: 0.375rem;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		font-size: 0.875rem;
		color: color-mix(in oklch, var(--color-base-content) 60%, transparent);
	}

	/* Люди: портреты 3:4, по 6 в ряд на широком, лентой вбок на телефоне. */
	.faces {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 0.75rem;
	}
	@media (min-width: 48rem) {
		.faces {
			grid-template-columns: repeat(8, minmax(0, 1fr));
		}
	}
	@media (min-width: 80rem) {
		.faces {
			grid-template-columns: repeat(12, minmax(0, 1fr));
		}
	}
	.face {
		display: flex;
		flex-direction: column;
		gap: 0.625rem;
	}
	.face-photo {
		display: grid;
		place-items: center;
		aspect-ratio: 3 / 4;
		overflow: hidden;
		border-radius: 0.875rem;
		background: var(--color-base-200);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06);
	}
	.face-photo img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		object-position: 50% 20%;
		filter: grayscale(1) contrast(1.05);
		transition:
			filter 0.4s,
			transform 0.6s cubic-bezier(0.2, 0.7, 0.2, 1);
	}
	.face:hover .face-photo img {
		filter: none;
		transform: scale(1.05);
	}
	.face-name {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		font-size: 0.75rem;
		font-weight: 600;
		line-height: 1.3;
	}
	.face:hover .face-name {
		color: var(--color-primary);
	}
	/* Каналы: 4 в ряд на широком, 2 — на телефоне. */
	.channels {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	@media (min-width: 64rem) {
		.channels {
			grid-template-columns: repeat(4, minmax(0, 1fr));
			gap: 1rem;
		}
	}
	.channel {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: 0.375rem;
		height: 100%;
		border-radius: 1.5rem;
		padding: 1.25rem;
		background:
			radial-gradient(
				120% 100% at 0% 0%,
				color-mix(in oklch, var(--glow) 18%, transparent),
				transparent 60%
			),
			var(--color-base-200);
		box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.06);
		transition:
			transform 0.25s,
			box-shadow 0.25s;
	}
	.channel:hover {
		transform: translateY(-3px);
		box-shadow: inset 0 0 0 1px color-mix(in oklch, var(--glow) 55%, transparent);
	}
	.channel-title {
		margin-top: 0.75rem;
		font-size: 1.125rem;
		font-weight: 700;
	}
	.channel-meta {
		font-size: 0.8125rem;
		color: color-mix(in oklch, var(--color-base-content) 70%, transparent);
	}
	.channel-live {
		display: inline-flex;
		align-items: center;
		gap: 0.375rem;
		font-size: 0.8125rem;
		color: var(--color-success);
	}
	.channel-live i {
		width: 0.5rem;
		height: 0.5rem;
		border-radius: 50%;
		background: currentColor;
		box-shadow: 0 0 0 3px color-mix(in oklch, currentColor 25%, transparent);
	}
	.channel-go {
		margin-top: auto;
		padding-top: 0.75rem;
		font-size: 0.875rem;
		font-weight: 600;
		color: var(--glow);
	}

	/* Студии: по 2 / 3 / 4 в ряд; логотип на светлой плашке, чтобы тёмные знаки читались. */
	.studios {
		display: grid;
		grid-template-columns: repeat(2, minmax(0, 1fr));
		gap: 0.75rem;
	}
	@media (min-width: 48rem) {
		.studios {
			grid-template-columns: repeat(3, minmax(0, 1fr));
		}
	}
	@media (min-width: 80rem) {
		.studios {
			grid-template-columns: repeat(4, minmax(0, 1fr));
		}
	}
	/* Телефон (до 640px): плотнее, мельче, без лишних рамок; длинные ряды — лентой вбок. */
	@media (max-width: 40rem) {
		.block-gap {
			margin-bottom: 2.75rem;
		}
		/* Афиша: ниже и компактнее, постер — маленький справа сверху. */
		.spot {
			border-radius: 1.25rem;
		}
		.spot-link {
			grid-template-columns: 1fr 5.5rem;
			align-items: start;
			gap: 1rem;
			min-height: 0;
			padding: 1.25rem 1.25rem 4.25rem;
		}
		.spot-poster {
			display: block;
			width: 5.5rem;
			border-radius: 0.625rem;
		}
		.spot-text {
			gap: 0.625rem;
		}
		.spot-title {
			font-size: 1.875rem;
		}
		.spot-kicker {
			font-size: 0.6875rem;
			letter-spacing: 0.2em;
		}
		.spot-cta {
			padding: 0.5rem 1rem;
			font-size: 0.875rem;
		}
		.spot-tabs {
			inset-inline: 1.25rem;
			bottom: 1rem;
			gap: 0.5rem;
			overflow: visible;
		}
		/* Пять вкладок делят ширину поровну: без минимума, подпись — с многоточием. */
		.spot-tabs button {
			min-width: 0;
			font-size: 0.6875rem;
		}
		.spot-tabs button span {
			display: block;
			overflow: hidden;
			text-overflow: ellipsis;
			white-space: nowrap;
		}
		/* Разделы: фильмы на всю ширину сверху, остальные — 2×2. */
		/* Первая строка — «Фильмы» во всю ширину, выше остальных; дальше строки по 9rem. */
		.bento {
			grid-template-rows: 12rem;
			grid-auto-rows: 9rem;
			gap: 0.625rem;
		}
		.bento > li.big {
			grid-row: span 1;
		}
		.tile {
			border-radius: 1.125rem;
			padding: 1rem;
		}
		.tile-title {
			font-size: 1.125rem;
		}
		.big .tile-title {
			font-size: 1.75rem;
		}
		.tile-count {
			font-size: 0.75rem;
		}
		.tile-wall {
			gap: 0.375rem;
		}
		/* Актуальное: строки компактнее. */
		.chart-row {
			gap: 0.75rem;
			padding: 0.375rem 0.25rem;
		}
		.chart-n {
			width: 1.75rem;
			font-size: 1.125rem;
		}
		.chart-cover {
			width: 2.5rem;
		}
		.chart-title {
			font-size: 0.9375rem;
		}
		/* Жанры: карточка ИИ компактнее, плитки — ниже. */
		.ai {
			border-radius: 1.25rem;
			padding: 1.25rem;
			gap: 0.75rem;
		}
		.ai-title {
			font-size: 1.375rem;
		}
		.ai-text {
			font-size: 0.875rem;
		}
		.ai-chip {
			padding: 0.4375rem 0.875rem;
			font-size: 0.8125rem;
		}
		.genres {
			gap: 0.5rem;
		}
		.genre {
			min-height: 6rem;
			border-radius: 1rem;
			padding: 0.875rem 1rem;
		}
		.genre-name {
			font-size: 1rem;
		}
		.marquee {
			margin-top: 1.25rem;
			gap: 0.5rem;
		}
		.tag {
			padding: 0.375rem 0.75rem;
			font-size: 0.8125rem;
		}
		/* Подборки: лентой вбок, по карточке на ~85% ширины. */
		.cols-3 {
			grid-auto-flow: column;
			grid-auto-columns: 85%;
			grid-template-columns: none;
			gap: 0.75rem;
			overflow-x: auto;
			scroll-snap-type: x mandatory;
			scrollbar-width: none;
			margin-inline: -1rem;
			padding-inline: 1rem;
			scroll-padding-inline: 1rem;
		}
		.cols-3::-webkit-scrollbar {
			display: none;
		}
		.cols-3 > li {
			scroll-snap-align: start;
		}
		.coll {
			gap: 1rem;
			padding: 1rem;
			border-radius: 1.25rem;
		}
		.coll-stack {
			width: 4.25rem;
			height: 6.25rem;
		}
		.coll-card {
			width: 3.25rem;
		}
		.coll-title {
			font-size: 1rem;
		}
		/* Люди: лентой вбок. */
		.faces {
			grid-auto-flow: column;
			grid-auto-columns: 5rem;
			grid-template-columns: none;
			gap: 0.75rem;
			overflow-x: auto;
			scrollbar-width: none;
		}
		.faces::-webkit-scrollbar {
			display: none;
		}
		.face-photo {
			border-radius: 1rem;
		}
		.face-name {
			font-size: 0.8125rem;
		}
		.channel {
			border-radius: 1.125rem;
			padding: 1rem;
		}
		.channel-title {
			font-size: 1rem;
		}
	}

	/* Сенсорный экран: наведения нет — бегущие строки не остановить. Вместо них три ленты,
	   которые листаются пальцем; дубли для бесшовной прокрутки не нужны. */
	@media (hover: none) {
		.marquee {
			mask-image: none;
		}
		.marquee-row {
			width: auto;
			animation: none;
			overflow-x: auto;
			scrollbar-width: none;
			overscroll-behavior-x: contain;
		}
		.marquee-row::-webkit-scrollbar {
			display: none;
		}
		.marquee-row li {
			flex-shrink: 0;
		}
		.marquee-row li[aria-hidden='true'] {
			display: none;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.ai-orb,
		.marquee-row {
			animation: none;
		}
		.marquee-row {
			flex-wrap: wrap;
			width: auto;
		}
		.marquee-row li[aria-hidden='true'] {
			display: none;
		}
		.coll-card,
		.tile,
		.genre,
		.coll {
			transition: none;
		}
	}
</style>
