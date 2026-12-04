# Баннеры страниц (задача для фронтенда)

> **Где показываются баннеры — только на страницах разделов каталога** (`/films`, `/series`,
> `/books`, `/games`, … — маршрут `src/routes/[kind=kind]/+page`). Загружаются в
> `[kind=kind]/+page.server.ts`, рисуются в `[kind=kind]/+page.svelte`.
>
> На страницах сущностей (`/films/<slug>`, книги, картины, люди, студии), на главной и во всех
> остальных разделах баннеров **нет**: ни разметки, ни кода карусели, ни запроса к API. Не
> возвращать их в корневой `+layout` — тогда код карусели и запрос попадают в каждую страницу,
> включая статические карточки, и замедляют их открытие.

> **Свежесть.** Баннеры вшиты в статику раздела (`films.html.br`), в базу при открытии страницы
> никто не ходит. Обновляются: сразу после создания, правки или удаления в админке (бэкенд шлёт
> ISR-сигнал на `/films`, `/series`, `/books`, `/games`, `/paintings` — `spawn_banner_pages` в
> `modules/catalog/src/admin/banners.rs`) и по таймеру раз в 10 минут (`ISR_SECTIONS_REFRESH_SEC`
> в `server/index.js`). Период показа (`starts_at`/`ends_at`) учитывается при рендере, поэтому
> начало и конец показа срабатывают с точностью до этого таймера.

Бэкенд готов (nexus `80b3e21`). Баннеры (промо, новости) настраиваются в админке, у каждой страницы свой набор.

## API

Публично, без токена:

```
GET /api/v1/catalog/banners?page=<page>
```

- `page`: `home` | `films` | `series` | `books` | `games` | `people`; другое значение → 400.
- Ответ: массив `Banner[]` (не `Page`), не больше 20, уже отсортирован по `position`. Отдаются только активные баннеры в периоде показа, фильтровать на клиенте не надо.

```ts
type Banner = {
	id: string; // uuid
	page: string;
	title: string; // до 300 символов
	subtitle: string | null;
	image_url: string; // http(s)
	link_url: string | null; // http(s)://… или путь сайта "/films/dune-2021"
	position: number;
	is_active: boolean;
	starts_at: string | null; // ISO
	ends_at: string | null;
	created_at: string;
	updated_at: string;
};
```

Админка (токен админа; 401 без токена, 403 не админ, 400 валидация, 404 нет id):

| Метод  | Путь                                                 | Тело / ответ                                                                                                        |
| ------ | ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/catalog/admin/banners?page=&limit=&offset=` | `Page<Banner>` (все, включая выключенные)                                                                           |
| POST   | `/api/v1/catalog/admin/banners`                      | `{page, title, image_url, subtitle?, link_url?, position?=0, is_active?=true, starts_at?, ends_at?}` → 201 `Banner` |
| PATCH  | `/api/v1/catalog/admin/banners/{id}`                 | любые поля; `null` очищает `subtitle`, `link_url`, `starts_at`, `ends_at` → 200 `Banner`                            |
| DELETE | `/api/v1/catalog/admin/banners/{id}`                 | 204                                                                                                                 |

Правила: `ends_at > starts_at`; `image_url` только http(s); `link_url` — http(s) или путь с `/` (не `//`).

Событий (SSE/WS) нет: страница просто запрашивает список при загрузке.

## Что сделать

1. **API-клиент:** `getBanners(page)` и админские `list/create/update/delete`.
2. **Компонент `BannerCarousel`** (Tailwind + DaisyUI `carousel`), вверху страниц:
   - главная → `home`; фильмы → `films`; сериалы → `series`; книги → `books`; игры → `games`; люди → `people`;
   - загрузка в `+page.server.ts` (SSR, публичные страницы); ошибка или пустой массив → блок не показывать, страница не должна падать;
   - картинка на всю ширину (фиксированный `aspect-ratio`, `object-cover`, `loading="lazy"` кроме первого слайда), поверх — `title` и `subtitle`;
   - `link_url`: путь `/…` → внутренняя ссылка SvelteKit, `http(s)` → `target="_blank" rel="noopener"`; без ссылки — баннер не кликабелен;
   - несколько баннеров → автопрокрутка (пауза при hover и `prefers-reduced-motion`), точки и стрелки; один баннер → без управления.
3. **Админка `/admin/banners`:**
   - таблица с фильтром по странице и пагинацией;
   - форма создания и редактирования: страница (select из 6 значений), заголовок, подзаголовок, URL картинки с превью, ссылка, позиция, активность, период показа (datetime-local → ISO);
   - удаление с подтверждением в интерфейсе;
   - ошибки 400 показывать у формы (`{"error","code"}`).
4. `pnpm verify`.

Для проверки на бэкенде создан тестовый баннер для `films` (заголовок «Тестовый баннер»).
