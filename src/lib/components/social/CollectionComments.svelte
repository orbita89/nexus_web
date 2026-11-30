<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/state';
	import { errorMessage } from '#lib/api/errors.ts';
	import type { SchemaCollectionComment } from '#lib/api/generated/social.ts';
	import { api, session } from '#lib/auth/session.svelte.ts';
	import { browserApi } from '#lib/social/card-live.svelte.ts';
	import {
		COMMENT_MAX,
		adminDeleteCollectionComment,
		collectionCommentError,
		deleteCollectionComment,
		isCommentsLocked,
		listCollectionComments,
		postCollectionComment,
		setCommentsLocked
	} from '#lib/social/collections.ts';
	import { displayName } from '#lib/social/reviews.ts';
	import { loginUrl } from '#lib/utils/redirect.ts';
	import Avatar from '#lib/components/Avatar.svelte';
	import ModerateButton from './ModerateButton.svelte';
	import TimeAgo from './TimeAgo.svelte';

	// Обсуждение коллекции: плоский список с бэкенда (старые первыми), показываем новые сверху:
	// грузим с хвоста, «Показать ещё» дочитывает более ранние. Ответы — под своим корнем
	// одним уровнем, внутри ветки по порядку (как в переписке). Грузится только в браузере, чтобы страница особой коллекции оставалась
	// кешируемой. Владелец и админ закрывают/открывают обсуждение; админ пишет и в закрытое.
	let {
		collectionId,
		ownerId,
		count = 0,
		locked: lockedInitial = false
	}: { collectionId: string; ownerId: string; count?: number; locked?: boolean } = $props();

	const PAGE = 50;
	const uid = $props.id();

	let items = $state<SchemaCollectionComment[]>([]);
	let total = $state<number | null>(null);
	/** Смещение первого загруженного комментария: всё, что левее, ещё не подгружено. */
	let start = $state(0);
	let loading = $state(false);
	let loadError = $state('');
	// svelte-ignore state_referenced_locally
	let locked = $state(lockedInitial);
	let lockBusy = $state(false);
	let draft = $state('');
	/** Подставленное при «Ответить» имя: пока в поле только оно, при новом ответе его заменяем. */
	let lastMention = '';
	let replyTo = $state<SchemaCollectionComment | null>(null);
	let busy = $state(false);
	let error = $state('');

	const isAdmin = $derived(session.status === 'authed' && session.user?.role === 'admin');
	const isOwner = $derived(session.status === 'authed' && session.user?.id === ownerId);
	const canPost = $derived(session.status === 'authed' && (!locked || isAdmin));
	const shownTotal = $derived(total ?? count);

	// Корни по порядку, под каждым — его ответы по порядку. Корень всегда старше ответов, так что
	// при «старые сверху» он уже загружен; ответ без корня (на всякий случай) — как корень.
	const threads = $derived.by(() => {
		const ids = new Set(items.map((c) => c.id));
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- локальная, внутри $derived
		const replies = new Map<string, SchemaCollectionComment[]>();
		const roots: SchemaCollectionComment[] = [];
		for (const c of items) {
			if (c.parent_id && ids.has(c.parent_id)) {
				const list = replies.get(c.parent_id) ?? [];
				list.push(c);
				replies.set(c.parent_id, list);
			} else roots.push(c);
		}
		// Новые ветки сверху.
		return roots.toReversed().map((root) => ({ root, replies: replies.get(root.id) ?? [] }));
	});

	async function reload() {
		loading = true;
		loadError = '';
		try {
			let res = await listCollectionComments(browserApi(), collectionId, {
				limit: PAGE,
				offset: 0
			});
			let offset = 0;
			// Комментариев больше страницы — новые лежат в хвосте: берём его.
			if (res.total > PAGE) {
				offset = res.total - PAGE;
				res = await listCollectionComments(browserApi(), collectionId, { limit: PAGE, offset });
			}
			items = res.items;
			total = res.total;
			start = offset;
		} catch (e) {
			loadError = errorMessage(e);
		} finally {
			loading = false;
		}
	}

	/** Ещё более ранние комментарии: страница левее уже загруженного. */
	async function more() {
		loading = true;
		loadError = '';
		try {
			const offset = Math.max(0, start - PAGE);
			const res = await listCollectionComments(browserApi(), collectionId, {
				limit: start - offset,
				offset
			});
			const seen = new Set(items.map((c) => c.id));
			items = [...res.items.filter((c) => !seen.has(c.id)), ...items];
			total = res.total;
			start = offset;
		} catch (e) {
			loadError = errorMessage(e);
		} finally {
			loading = false;
		}
	}

	onMount(() => {
		void reload();
	});

	/** Ответ начинается с имени адресата («Антон Гусев, привет!») — его подсвечиваем в тексте. */
	function addresseeOf(body: string): string | null {
		for (const c of items) {
			const name = displayName(c.author);
			if (body.startsWith(`${name},`)) return name;
		}
		return null;
	}

	function startReply(comment: SchemaCollectionComment) {
		// Ответ на ответ бэкенд всё равно привяжет к корню — сразу отвечаем корню.
		const rootId = comment.parent_id ?? comment.id;
		replyTo = items.find((c) => c.id === rootId) ?? comment;
		error = '';
		// Имя адресата сразу в поле: в ветке видно, кому именно отвечают.
		const mention = `${displayName(comment.author)}, `;
		if (!draft.trim() || draft === lastMention) draft = mention;
		lastMention = mention;
		void tick().then(() => document.getElementById(`${uid}-input`)?.focus());
	}

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const body = draft.trim();
		if (!body) return;
		if (body.length > COMMENT_MAX) {
			error = `Комментарий — не длиннее ${COMMENT_MAX} символов.`;
			return;
		}
		busy = true;
		error = '';
		try {
			const comment = await postCollectionComment(api, collectionId, body, replyTo?.id ?? null);
			items = [...items, comment];
			total = (total ?? 0) + 1;
			draft = '';
			lastMention = '';
			replyTo = null;
		} catch (e) {
			if (isCommentsLocked(e)) locked = true;
			error = collectionCommentError(e, errorMessage);
		} finally {
			busy = false;
		}
	}

	function removed(id: string) {
		// Удаление корня убирает и его ответы.
		const gone = items.filter((c) => c.id === id || c.parent_id === id).length;
		items = items.filter((c) => c.id !== id && c.parent_id !== id);
		total = Math.max(0, (total ?? gone) - gone);
		if (replyTo && (replyTo.id === id || replyTo.parent_id === id)) replyTo = null;
	}

	async function removeOwn(id: string) {
		error = '';
		try {
			await deleteCollectionComment(api, id);
			removed(id);
		} catch (e) {
			error = collectionCommentError(e, errorMessage);
		}
	}

	async function toggleLock() {
		lockBusy = true;
		error = '';
		try {
			const updated = await setCommentsLocked(api, collectionId, !locked, !isOwner && isAdmin);
			locked = updated.comments_locked;
		} catch (e) {
			error = collectionCommentError(e, errorMessage);
		} finally {
			lockBusy = false;
		}
	}
</script>

{#snippet comment(c: SchemaCollectionComment, reply: boolean)}
	{@const own = session.user?.id === c.author.id}
	{@const addressee = reply ? addresseeOf(c.body) : null}
	<div class="flex gap-2.5">
		<Avatar user={c.author} size={reply ? 'w-7' : 'w-9'} />
		<div class="min-w-0 flex-1 text-sm">
			<p class="flex items-baseline justify-between gap-x-3">
				<span class="min-w-0 truncate">
					<a href="/u/{c.author.username}" class="font-semibold hover:text-primary"
						>{displayName(c.author)}</a
					>
				</span>
				<span class="shrink-0 text-xs text-base-content/40"><TimeAgo iso={c.created_at} /></span>
			</p>
			<p class="mt-0.5 leading-relaxed break-words whitespace-pre-line text-base-content/85">
				{#if addressee}<span class="font-semibold text-base-content">{addressee}</span>{c.body.slice(
						addressee.length
					)}{:else}{c.body}{/if}
			</p>
			<p class="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-base-content/45">
				{#if canPost}
					<button class="transition-colors hover:text-base-content" onclick={() => startReply(c)}
						>Ответить</button
					>
				{/if}
				{#if own}
					<button class="transition-colors hover:text-error" onclick={() => removeOwn(c.id)}
						>Удалить</button
					>
				{:else if isAdmin}
					<ModerateButton
						compact
						label="Удалить"
						question={reply ? 'Удалить комментарий?' : 'Удалить комментарий вместе с ответами?'}
						action={async () => {
							await adminDeleteCollectionComment(api, c.id);
							removed(c.id);
						}}
					/>
				{/if}
			</p>
		</div>
	</div>
{/snippet}

{#snippet composer()}
			<form class="flex flex-col gap-2" onsubmit={submit}>
				{#if replyTo}
					<p class="flex items-center gap-2 px-1 text-xs text-base-content/55">
						Ответ для <span class="font-semibold">{displayName(replyTo.author)}</span>
						<button
							type="button"
							class="transition-colors hover:text-base-content"
							aria-label="Отменить ответ"
							onclick={() => {
								if (draft === lastMention) draft = '';
								replyTo = null;
							}}>✕</button
						>
					</p>
				{/if}
				<label class="sr-only" for="{uid}-input">Ваш комментарий</label>
				<div
					class="flex items-end gap-2 rounded-3xl bg-base-200/70 p-1.5 pl-5 ring-1 ring-base-content/10 transition focus-within:ring-base-content/30"
				>
					<textarea
						id="{uid}-input"
						class="max-h-48 min-h-10 flex-1 resize-none self-center border-0 bg-transparent py-2 text-sm outline-none placeholder:text-base-content/40"
						rows="1"
						placeholder={replyTo ? 'Ваш ответ…' : 'Напишите комментарий…'}
						maxlength={COMMENT_MAX}
						disabled={busy}
						bind:value={draft}
						onkeydown={(e) => {
							// Enter отправляет, Shift+Enter — новая строка.
							if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
								e.preventDefault();
								e.currentTarget.form?.requestSubmit();
							}
						}}
					></textarea>
					<button
						class="flex size-10 shrink-0 items-center justify-center rounded-full bg-base-content text-base-100 transition hover:bg-base-content/85 disabled:bg-base-content/10 disabled:text-base-content/30"
						disabled={busy || !draft.trim()}
						aria-label="Отправить"
					>
						<svg
							class="size-5"
							viewBox="0 0 24 24"
							fill="none"
							stroke="currentColor"
							stroke-width="2.2"
							stroke-linecap="round"
							stroke-linejoin="round"
							aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" /></svg
						>
					</button>
				</div>
			</form>
{/snippet}

<section class="mx-auto max-w-4xl" aria-labelledby="{uid}-title">
	<div class="mb-5 flex flex-wrap items-center justify-between gap-3">
		<h2 id="{uid}-title" class="flex items-center gap-2.5 text-lg font-semibold">
			Обсуждение
			<span
				class="rounded-full bg-base-content/10 px-2.5 py-0.5 text-sm font-medium text-base-content/70 tabular-nums"
				>{shownTotal}</span
			>
		</h2>
		{#if isOwner || isAdmin}
			<button
				class="rounded-full px-3 py-1.5 text-xs text-base-content/55 ring-1 ring-base-content/10 transition hover:bg-base-content/5 hover:text-base-content disabled:opacity-50"
				disabled={lockBusy}
				onclick={toggleLock}
			>
				{locked ? 'Открыть обсуждение' : 'Закрыть обсуждение'}
			</button>
		{/if}
	</div>

	{#if locked}
		<p
			class="mb-4 rounded-2xl bg-base-200/70 px-4 py-3 text-sm text-base-content/70 ring-1 ring-base-content/5"
			role="status"
		>
			Обсуждение закрыто{#if isAdmin}. Как администратор вы можете писать{/if}.
		</p>
	{/if}

	<!-- Поле ввода — сверху: под сотней комментариев его пришлось бы искать в самом низу. Одна
	     капсула: поле и круглая кнопка отправки внутри, как в чате с ИИ. -->
	<div class="mb-6">
		{#if session.status === 'guest'}
			<a
				href={loginUrl(page.url)}
				class="block rounded-2xl bg-base-200/60 px-5 py-4 text-sm text-base-content/60 ring-1 ring-base-content/5 transition hover:text-base-content"
				>Войдите, чтобы участвовать в обсуждении →</a
			>
		{:else if canPost && !replyTo}
			{@render composer()}
		{/if}
		{#if error}<p role="alert" class="mt-2 px-1 text-xs text-error">{error}</p>{/if}
	</div>

	{#if threads.length}
		<ul class="flex flex-col gap-2" aria-label="Комментарии">
			{#each threads as t (t.root.id)}
				<li class="rounded-2xl bg-base-200/50 p-3 ring-1 ring-base-content/5 sm:p-4">
					{@render comment(t.root, false)}
					{#if t.replies.length}
						<ul class="mt-3 ml-4 flex flex-col gap-4 border-l border-base-content/10 pl-4 sm:ml-5">
							{#each t.replies as r (r.id)}
								<li>{@render comment(r, true)}</li>
							{/each}
						</ul>
					{/if}
					<!-- Ответ пишется прямо в ветке, под комментарием, а не в поле наверху страницы. -->
					{#if canPost && replyTo && (replyTo.id === t.root.id || replyTo.parent_id === t.root.id)}
						<div class="mt-3 ml-4 border-l border-base-content/10 pl-4 sm:ml-5">
							{@render composer()}
						</div>
					{/if}
				</li>
			{/each}
		</ul>
		{#if start > 0}
			<button
				class="mx-auto mt-4 block rounded-full px-5 py-2 text-sm text-base-content/60 ring-1 ring-base-content/10 transition hover:bg-base-content/5 hover:text-base-content disabled:opacity-50"
				disabled={loading}
				onclick={more}>Показать ещё</button
			>
		{/if}
	{:else if loading}
		<div class="h-24 w-full skeleton rounded-2xl" aria-hidden="true"></div>
	{:else if total === 0}
		<p class="rounded-2xl bg-base-200/40 px-5 py-8 text-center text-sm text-base-content/45">
			Комментариев пока нет — напишите первым.
		</p>
	{/if}
	{#if loadError}
		<p role="alert" class="mt-2 text-sm text-error">
			{loadError}
			<button class="link" onclick={reload}>Повторить</button>
		</p>
	{/if}
</section>
