<script lang="ts">
	import { session } from '#lib/auth/session.svelte.ts';
	import { READER_ROLES } from '#lib/reader/access.ts';
	import { loginUrl } from '#lib/utils/redirect.ts';
	import { HERO_GLASS } from './buttons.ts';

	// «Читать» на карточке книги. Страница статическая и одна для всех: в HTML — только «есть файл»
	// и «публичная»; что показать этому читателю (открыть, войти, по приглашению), решается в
	// браузере после гидрации. Защита — на сервере: читалка всё равно получит 401/403 и покажет его.
	let { slug }: { slug: string; publicRead?: boolean } = $props();

	const href = $derived(`/books/${slug}/read`);
	// Кнопку видят только админ и подписчик (vip): остальным — ни «Войдите», ни «Доступ по
	// приглашению», просто нет кнопки. Страница статическая, поэтому до гидрации её нет у всех.
	const allowed = $derived(
		session.status === 'authed' && !!session.user?.role && READER_ROLES.includes(session.user.role)
	);
</script>

{#snippet book()}
	<svg
		class="size-4"
		viewBox="0 0 24 24"
		fill="none"
		stroke="currentColor"
		stroke-width="2"
		stroke-linecap="round"
		stroke-linejoin="round"
		aria-hidden="true"
		><path d="M2 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H2z" /><path
			d="M22 4h-7a3 3 0 0 0-3 3v13a2 2 0 0 1 2-2h8z"
		/></svg
	>
{/snippet}

{#if allowed}
	<a {href} class={HERO_GLASS} data-sveltekit-preload-data="off">{@render book()} Читать</a>
{/if}
