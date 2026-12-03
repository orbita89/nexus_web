// Очистка content_html баннеров (отдельный модуль: DOMPurify ~11 КБ br грузится только там,
// где на странице есть HTML-баннер, а не на каждой странице с каруселью).
// Бэкенд HTML уже санитизирует (allowlist), на фронте — ещё раз
// DOMPurify. DOMPurify нужен DOM, поэтому санитизация только в браузере; при SSR
// (и пока не гидратировались) выводим только текст без разметки — это безопасно всегда.
import DOMPurify from 'dompurify';
import { isExternal } from './bannerHtml.ts';

let hooked = false;

function setup() {
	if (hooked) return;
	hooked = true;
	// Внешние ссылки — в новой вкладке; внутренние (/…) остаются обычными <a>,
	// их клики перехватывает роутер SvelteKit.
	DOMPurify.addHook('afterSanitizeAttributes', (node) => {
		if (node.tagName !== 'A') return;
		const href = node.getAttribute('href') ?? '';
		if (isExternal(href)) {
			node.setAttribute('target', '_blank');
			node.setAttribute('rel', 'noopener noreferrer');
		} else {
			node.removeAttribute('target');
		}
	});
}

/** Санитизированный HTML (только в браузере). */
export function sanitizeBannerHtml(html: string): string {
	setup();
	return DOMPurify.sanitize(html, { USE_PROFILES: { html: true }, FORBID_TAGS: ['style', 'form'] });
}
