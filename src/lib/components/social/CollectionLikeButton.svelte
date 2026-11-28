<script lang="ts">
	import { errorMessage, unwrap } from '#lib/api/errors.ts';
	import { api, session } from '#lib/auth/session.svelte.ts';
	import { me } from '#lib/social/me.svelte.ts';
	import LikeHeart from './LikeHeart.svelte';

	// «Нравится» подборке — одно сердечко, как у профиля и у человека. Дизлайк бэкенд умеет
	// (`value: -1`), но мы его не предлагаем: нужен сигнал «мне нравится», а не оценка в обе
	// стороны, и в «Что нравится» попадает именно он.
	//
	// Запросов при открытии нет: число — из самой подборки (likes_count; у подборки редакции —
	// из статики, обновляется с её перерисовкой), свой голос — из снимка «моего» (me.svelte.ts,
	// collections: {id: 1 | -1}). Нажатие правит снимок сразу, ошибка — откат.
	let {
		collection
	}: {
		collection: { id: string; likes_count: number; mine?: number | null };
	} = $props();

	/** Свои нажатия на этой странице: статика могла ещё не перерисоваться. */
	let delta = $state(0);
	let busy = $state(false);
	let error = $state('');

	$effect(() => {
		void collection.id;
		delta = 0;
		error = '';
	});

	const liked = $derived(session.status === 'authed' && me.collectionVote(collection.id) === 1);
	const count = $derived(Math.max(0, collection.likes_count + delta));

	async function toggle() {
		if (busy) return;
		const before = me.collectionVote(collection.id);
		const next = !liked;
		// Если раньше стоял дизлайк, он снимется сам — у нас его всё равно негде показать.
		me.setCollectionVote(collection.id, next ? 1 : null);
		delta += next ? 1 : -1;
		busy = true;
		error = '';
		const params = { path: { id: collection.id } };
		try {
			await unwrap(
				next
					? api.social.PUT('/api/v1/social/collections/{id}/like', { params, body: { value: 1 } })
					: api.social.DELETE('/api/v1/social/collections/{id}/like', { params })
			);
		} catch (e) {
			me.setCollectionVote(collection.id, before);
			delta -= next ? 1 : -1;
			error = errorMessage(e);
		} finally {
			busy = false;
		}
	}
</script>

<div class="inline-flex items-center gap-2">
	<LikeHeart {count} {liked} {busy} title="Нравится подборка" red={true} onclick={toggle} />
	{#if error}<p role="alert" class="text-sm text-error">{error}</p>{/if}
</div>
