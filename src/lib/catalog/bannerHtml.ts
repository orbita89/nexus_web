// Вывод content_html баннеров. Бэкенд HTML уже санитизирует (allowlist), в браузере — ещё раз
// DOMPurify (bannerSanitize.ts, подгружается лениво). При SSR и до загрузки — только текст.

export const isExternal = (href: string) => /^https?:\/\//i.test(href) || href.startsWith('//');

/** Текстовый запасной вариант для SSR: теги вырезаются, текст экранирует сам Svelte. */
export function bannerHtmlText(html: string): string {
	return html
		.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]*>/g, ' ')
		.replace(/&nbsp;/g, ' ')
		.replace(/&amp;/g, '&')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/\s+/g, ' ')
		.trim();
}
