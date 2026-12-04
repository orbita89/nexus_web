#!/usr/bin/env node
// Подборки редакции и баннеры по всем разделам. Состав — РУЧНОЙ: список названий (с годом),
// которые скрипт находит в каталоге поиском. Автоподбор по тегу и рейтингу давал мусор
// («Коралина» в ужасах, случайные картины) — им больше не пользуемся.
//
// Повторный запуск СИНХРОНИЗИРУЕТ: подборка с тем же slug приводится к списку (лишнее
// удаляется, недостающее добавляется, порядок — как в списке), баннеру меняется картинка.
//
//   DRY=1 node scripts/seed-collections.mjs           # что найдётся и что нет — без записи
//   NEXUS_LOGIN=admin NEXUS_PASSWORD=… node scripts/seed-collections.mjs
//   NEXUS_TOKEN=… BASE=https://site node scripts/seed-collections.mjs
//
// Строка списка: 'Название' или 'Название|год' (год — для одноимённых: «Оно|2017»).
// Не найдено — «не найдено: …» в выводе: поправить название под каталог.

const BASE = process.env.BASE ?? 'https://localhost';
const DRY = Boolean(process.env.DRY);
if (BASE.startsWith('https://localhost')) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

/** @type {{ slug: string, title: string, description: string, kind: string[], works: string[] }[]} */
const PRESETS = [
	// ── Фильмы
	{
		slug: 'klassika-kino',
		title: 'Классика кино',
		description: 'Фильмы, на которых выросло кино.',
		kind: ['movie'],
		works: [
			'Крёстный отец|1972',
			'Касабланка|1942',
			'Гражданин Кейн|1941',
			'Психо|1960',
			'Головокружение|1958',
			'Окно во двор|1954',
			'12 разгневанных мужчин|1957',
			'Семь самураев|1954',
			'Хороший, плохой, злой|1966',
			'Доктор Стрейнджлав, или Как я научился не волноваться и полюбил атомную бомбу|1964',
			'2001 год: Космическая одиссея|1968',
			'Пролетая над гнездом кукушки|1975',
			'Таксист|1976',
			'Сансет бульвар|1950',
			'В джазе только девушки|1959',
			'Лоуренс Аравийский|1962',
			'Римские каникулы|1953',
			'Огни большого города|1931',
			'Унесённые ветром|1939',
			'Крёстный отец 2|1974',
			'Сталкер|1979',
			'Солярис|1972'
		]
	},
	{
		slug: 'luchshie-filmy-90-h',
		title: 'Лучшие фильмы 90-х',
		description: 'Десятилетие, которое дало «Криминальное чтиво», «Матрицу» и «Бойцовский клуб».',
		kind: ['movie'],
		works: [
			'Побег из Шоушенка|1994',
			'Криминальное чтиво|1994',
			'Бойцовский клуб|1999',
			'Матрица|1999',
			'Форрест Гамп|1994',
			'Молчание ягнят|1991',
			'Семь|1995',
			'Славные парни|1990',
			'Список Шиндлера|1993',
			'Леон|1994',
			'Зелёная миля|1999',
			'Спасти рядового Райана|1998',
			'Подозрительные лица|1995',
			'Терминатор 2: Судный день|1991',
			'Схватка|1995',
			'Большой Лебовски|1998',
			'Красота по-американски|1999',
			'Парк Юрского периода|1993',
			'Король Лев|1994',
			'Шестое чувство|1999',
			'Фарго|1996',
			'Брат|1997'
		]
	},
	{
		slug: 'luchshie-filmy-2010-h',
		title: 'Лучшие фильмы 2010-х',
		description: 'Главное кино прошлого десятилетия.',
		kind: ['movie'],
		works: [
			'Начало|2010',
			'Интерстеллар|2014',
			'Одержимость|2014',
			'Паразиты|2019',
			'Безумный Макс: Дорога ярости|2015',
			'Тёмный рыцарь: Возрождение легенды|2012',
			'Джокер|2019',
			'Волк с Уолл-стрит|2013',
			'Остров проклятых|2010',
			'Джанго освобождённый|2012',
			'Социальная сеть|2010',
			'Бегущий по лезвию 2049|2017',
			'Прибытие|2016',
			'Отель «Гранд Будапешт»|2014',
			'Ла-Ла Ленд|2016',
			'Однажды в… Голливуде|2019',
			'Мстители: Финал|2019',
			'Пленницы|2013',
			'Убийца|2015',
			'Левиафан|2014'
		]
	},
	{
		slug: 'uzhasy-kotorye-pugayut',
		title: 'Ужасы, которые правда пугают',
		description: 'Лучшие фильмы ужасов — смотреть при свете.',
		kind: ['movie'],
		works: [
			'Сияние|1980',
			'Изгоняющий дьявола|1973',
			'Нечто|1982',
			'Чужой|1979',
			'Ребёнок Розмари|1968',
			'Реинкарнация|2018',
			'Заклятие|2013',
			'Звонок|2002',
			'Оно|2017',
			'Синистер|2012',
			'Астрал|2010',
			'Хэллоуин|1978',
			'Техасская резня бензопилой|1974',
			'Кошмар на улице Вязов|1984',
			'Ведьма|2015',
			'Солнцестояние|2019',
			'Бабадук|2014',
			'Тихое место|2018',
			'Прочь|2017',
			'Мгла|2007',
			'Паранормальное явление|2009',
			'Птичий короб|2018'
		]
	},
	{
		slug: 'komedii-na-vecher',
		title: 'Комедии на вечер',
		description: 'Проверенные комедии — от классики до новых.',
		kind: ['movie'],
		works: [
			'1+1|2011',
			'Иван Васильевич меняет профессию|1973',
			'Бриллиантовая рука|1968',
			'Джентльмены удачи|1971',
			'Один дома|1990',
			'День сурка|1993',
			'Маска|1994',
			'Тупой и ещё тупее|1994',
			'Большой куш|2000',
			'Карты, деньги, два ствола|1998',
			'Мальчишник в Вегасе|2009',
			'SuperПерцы|2007',
			'Достать ножи|2019',
			'Назад в будущее|1985',
			'Типа крутые легавые|2007',
			'Кавказская пленница, или Новые приключения Шурика|1967',
			'Операция «Ы» и другие приключения Шурика|1965',
			'Шрек|2001',
			'Маленькая мисс Счастье|2006'
		]
	},
	{
		slug: 'nauchnaya-fantastika',
		title: 'Научная фантастика',
		description: 'Космос, будущее и искусственный разум.',
		kind: ['movie'],
		works: [
			'Бегущий по лезвию|1982',
			'Бегущий по лезвию 2049|2017',
			'Интерстеллар|2014',
			'Матрица|1999',
			'2001 год: Космическая одиссея|1968',
			'Чужой|1979',
			'Чужие|1986',
			'Терминатор|1984',
			'Прибытие|2016',
			'Из машины|2014',
			'Марсианин|2015',
			'Дюна|2021',
			'Дюна: Часть вторая|2024',
			'Гаттака|1997',
			'Район №9|2009',
			'Грань будущего|2014',
			'Луна 2112|2009',
			'Солярис|1972',
			'Сталкер|1979',
			'Начало|2010',
			'ВАЛЛ·И|2008'
		]
	},
	{
		slug: 'seychas-v-trende-kino',
		title: 'Сейчас в тренде',
		description: 'Громкие фильмы последних лет.',
		kind: ['movie'],
		works: [
			'Дюна: Часть вторая|2024',
			'Оппенгеймер|2023',
			'Барби|2023',
			'Анора|2024',
			'Субстанция|2024',
			'Конклав|2024',
			'Бруталист|2024',
			'Гладиатор 2|2024',
			'Дэдпул и Росомаха|2024',
			'Человек-паук: Паутина вселенных|2023',
			'Убийцы цветочной луны|2023',
			'Бедные-несчастные|2023',
			'Зона интересов|2023',
			'Падение империи|2024',
			'Головоломка 2|2024',
			'Грешники|2025'
		]
	},
	// ── Сериалы
	{
		slug: 'serialy-na-vse-vremena',
		title: 'Сериалы на все времена',
		description: 'Сериалы, которые пересматривают годами.',
		kind: ['series'],
		works: [
			'Во все тяжкие|2008',
			'Игра престолов|2011',
			'Подпольная империя|2010',
			'Прослушка|2002',
			'Настоящий детектив|2014',
			'Шерлок|2010',
			'Друзья|1994',
			'Чернобыль|2019',
			'Лучше звоните Солу|2015',
			'Острые козырьки|2013',
			'Твин Пикс|1990',
			'Офис|2005',
			'Наследники|2018',
			'Фарго|2014',
			'Мистер Робот|2015',
			'Тьма|2017',
			'Секретные материалы|1993',
			'Безумцы|2007',
			'Доктор Хаус|2004'
		]
	},
	{
		slug: 'kriminalnye-serialy',
		title: 'Криминальные сериалы',
		description: 'Детективы, мафия и наркокартели.',
		kind: ['series'],
		works: [
			'Во все тяжкие|2008',
			'Прослушка|2002',
			'Настоящий детектив|2014',
			'Острые козырьки|2013',
			'Фарго|2014',
			'Нарко|2015',
			'Охотник за разумом|2017',
			'Озарк|2017',
			'Лучше звоните Солу|2015',
			'Шерлок|2010',
			'Бригада|2002',
			'Бумажный дом|2017',
			'Декстер|2006',
			'Подпольная империя|2010',
			'Убийство|2011',
			'Слово пацана. Кровь на асфальте|2023'
		]
	},
	{
		slug: 'serialy-v-trende',
		title: 'Сериалы в тренде',
		description: 'О чём говорят последние сезоны.',
		kind: ['series'],
		works: [
			'Медведь|2022',
			'Одни из нас|2023',
			'Разделение|2022',
			'Дом Дракона|2022',
			'Игра в кальмара|2021',
			'Пингвин|2024',
			'Олененок|2024',
			'Фоллаут|2024',
			'Белый лотос|2021',
			'Пацаны|2019',
			'Аркейн|2021',
			'Очень странные дела|2016',
			'Переходный возраст|2025'
		]
	},
	{
		slug: 'komediynye-serialy',
		title: 'Комедийные сериалы',
		description: 'Серия на ужин — и настроение на вечер.',
		kind: ['series'],
		works: [
			'Друзья|1994',
			'Офис|2005',
			'Теория большого взрыва|2007',
			'Клиника|2001',
			'Как я встретил вашу маму|2005',
			'Американская семейка|2009',
			'Парки и зоны отдыха|2009',
			'Бруклин 9-9|2013',
			'Сайнфелд|1989',
			'В Филадельфии всегда солнечно|2005',
			'Чем мы заняты в тени|2019',
			'Тед Лассо|2020',
			'Шиттс Крик|2015',
			'Дрянь|2016',
			'Кремниевая долина|2014',
			'Сообщество|2009',
			'Воронины|2009',
			'Кухня|2012'
		]
	},
	{
		slug: 'luchshee-anime',
		title: 'Лучшее аниме',
		description: 'Аниме, с которого стоит начать: фильмы и сериалы.',
		kind: ['movie', 'series'],
		works: [
			'Унесённые призраками|2001',
			'Ходячий замок|2004',
			'Принцесса Мононоке|1997',
			'Мой сосед Тоторо|1988',
			'Твоё имя|2016',
			'Акира|1988',
			'Призрак в доспехах|1995',
			'Могила светлячков|1988',
			'Стальной алхимик: Братство|2009',
			'Атака титанов|2013',
			'Тетрадь смерти|2006',
			'Ковбой Бибоп|1998',
			'Евангелион|1995',
			'Охотник х Охотник|2011',
			'Ванпанчмен|2015',
			'Магическая битва|2020',
			'Врата Штейна|2011',
			'Форма голоса|2016',
			'Наруто|2002'
		]
	},
	{
		slug: 'anime-v-trende',
		title: 'Аниме в тренде',
		description: 'Что смотрят прямо сейчас.',
		kind: ['movie', 'series'],
		works: [
			'Фрирен, провожающая в последний путь|2023',
			'Магическая битва|2020',
			'Человек-бензопила|2022',
			'Solo Leveling: Поднятие уровня в одиночку|2024',
			'Дандадан|2024',
			'Семья шпиона|2022',
			'Клинок, рассекающий демонов: Собрание высших лун и деревня кузнецов|2023',
			'Синяя тюрьма: Блю Лок|2022',
			'Звёздное дитя|2023',
			'Подземелье вкусностей|2024',
			'Мальчик и птица|2023',
			'Судзумэ, закрывающая двери|2022',
			'Атака титанов|2013',
			'Ван-Пис|1999'
		]
	},
	// ── Книги
	{
		slug: 'knigi-kotorye-chitayut',
		title: 'Книги, которые читают',
		description: 'Книги, о которых говорят и которые передают друг другу.',
		kind: ['book'],
		works: [
			'1984',
			'Мастер и Маргарита',
			'Маленький принц',
			'Три товарища',
			'Убить пересмешника',
			'Над пропастью во ржи',
			'Великий Гэтсби',
			'Сто лет одиночества',
			'Шантарам',
			'Цветы для Элджернона',
			'451 градус по Фаренгейту',
			'Атлант расправил плечи',
			'Гордость и предубеждение',
			'Алхимик',
			'Скотный двор',
			'Норвежский лес',
			'Тень ветра'
		]
	},
	{
		slug: 'fantastika-i-fentezi-knigi',
		title: 'Фантастика и фэнтези',
		description: 'Книги о других мирах.',
		kind: ['book'],
		works: [
			'Властелин колец',
			'Хоббит, или Туда и обратно',
			'Хоббит',
			'Дюна',
			'Основание',
			'Гарри Поттер и философский камень',
			'Игра престолов',
			'Пикник на обочине',
			'Трудно быть богом',
			'Понедельник начинается в субботу',
			'Солярис',
			'Автостопом по галактике',
			'Нейромант',
			'Гиперион',
			'Игра Эндера',
			'Ведьмак',
			'Американские боги',
			'Задача трёх тел',
			'Марсианские хроники',
			'Имя ветра'
		]
	},
	{
		slug: 'detektivy-knigi',
		title: 'Детективы',
		description: 'Загадки, которые не отпускают до последней страницы.',
		kind: ['book'],
		works: [
			'Убийство в «Восточном экспрессе»',
			'Десять негритят',
			'Собака Баскервилей',
			'Этюд в багровых тонах',
			'Убийство Роджера Экройда',
			'Имя розы',
			'Девушка с татуировкой дракона',
			'Исчезнувшая',
			'Молчание ягнят',
			'Азазель',
			'Мальтийский сокол',
			'Долгое прощание',
			'Тайна Эдвина Друда',
			'Лунный камень',
			'Отель «У погибшего альпиниста»',
			'Эра милосердия'
		]
	},
	{
		slug: 'russkaya-klassika',
		title: 'Русская классика',
		description: 'Книги, которые стоит перечитать.',
		kind: ['book'],
		works: [
			'Преступление и наказание',
			'Война и мир',
			'Анна Каренина',
			'Братья Карамазовы',
			'Идиот',
			'Евгений Онегин',
			'Мёртвые души',
			'Герой нашего времени',
			'Отцы и дети',
			'Мастер и Маргарита',
			'Собачье сердце',
			'Тихий Дон',
			'Доктор Живаго',
			'Обломов',
			'Капитанская дочка',
			'Ревизор',
			'Вишнёвый сад',
			'Горе от ума',
			'Бесы'
		]
	},
	// ── Игры
	{
		slug: 'igry-stavshie-klassikoy',
		title: 'Игры, ставшие классикой',
		description: 'Игры, которые изменили индустрию.',
		kind: ['game'],
		works: [
			'Half-Life 2|2004',
			'Half-Life|1998',
			'Portal 2|2011',
			'The Last of Us|2013',
			'Red Dead Redemption 2|2018',
			'Grand Theft Auto V|2013',
			'Grand Theft Auto: San Andreas|2004',
			'BioShock|2007',
			'Mass Effect 2|2010',
			'Minecraft|2009',
			'Dark Souls|2011',
			'StarCraft|1998',
			'Diablo II|2000',
			'Heroes of Might and Magic III|1999',
			'Doom|1993',
			'Super Mario 64|1996',
			'The Legend of Zelda: Ocarina of Time|1998',
			'Metal Gear Solid|1998',
			'Silent Hill 2|2001',
			'Max Payne|2001',
			'Fallout 2|1998'
		]
	},
	{
		slug: 'rpg-na-sotni-chasov',
		title: 'RPG на сотни часов',
		description: 'Ролевые игры с огромными мирами.',
		kind: ['game'],
		works: [
			'The Witcher 3: Wild Hunt|2015',
			'The Elder Scrolls V: Skyrim|2011',
			'Baldur’s Gate III',
			'Elden Ring|2022',
			'Mass Effect 2|2010',
			'Starfield',
			'Fallout 3',
			'Fallout 4',
			'The Elder Scrolls IV: Oblivion',
			'Hogwarts Legacy',
			'Final Fantasy XVI',
			"Dragon's Dogma 2",
			'Diablo IV',
			'The Witcher 2: Assassins of Kings',
			'Mass Effect',
			'Dragon Age: Inquisition',
			'Starfield',
			'Final Fantasy X',
			'Fallout: New Vegas|2010',
			'Fallout 2|1998',
			'Disco Elysium|2019',
			'Dragon Age: Origins|2009',
			'Divinity: Original Sin 2|2017',
			'Persona 5|2016',
			'Final Fantasy VII|1997',
			'Planescape: Torment|1999',
			"Baldur's Gate II: Shadows of Amn|2000",
			'Kingdom Come: Deliverance|2018',
			'Cyberpunk 2077|2020',
			'Dark Souls|2011',
			'Star Wars: Knights of the Old Republic|2003'
		]
	},
	{
		slug: 'novye-igry',
		title: 'Новые игры',
		description: 'Громкие релизы последних лет.',
		kind: ['game'],
		works: [
			'Baldur’s Gate III',
			'Elden Ring|2022',
			'Black Myth: Wukong|2024',
			'Astro Bot|2024',
			'Hogwarts Legacy',
			'Starfield',
			'Diablo IV',
			'Final Fantasy XVI',
			'Lies of P',
			'Resident Evil 4|2023',
			'Marvel’s Spider-Man 2',
			'Ghost of Tsushima',
			'God of War Ragnarök',
			'Stellar Blade',
			'Palworld',
			'Lethal Company',
			'Armored Core VI: Fires of Rubicon',
			'Dead Space|2023',
			'Hi-Fi Rush',
			'Cyberpunk 2077|2020',
			'The Legend of Zelda: Tears of the Kingdom|2023',
			'Alan Wake 2|2023',
			'Final Fantasy VII Rebirth|2024',
			'Balatro|2024',
			'Kingdom Come: Deliverance II|2025',
			'Clair Obscur: Expedition 33|2025',
			'Hades II|2025',
			'Indiana Jones and the Great Circle|2024',
			'Helldivers 2|2024',
			'Hollow Knight: Silksong|2025'
		]
	},
	// ── Топ-100 книг (/books/top берёт отсюда; ручной: у книг нет IMDb и почти нет оценок сайта)
	{
		slug: 'top-100-knig',
		title: 'Топ-100 книг',
		description:
			'Сто книг, которые стоит прочитать: русская и мировая классика, лучшая проза XX века и фантастика.',
		kind: ['book'],
		limit: 100,
		works: [
			'Мастер и Маргарита',
			'1984',
			'Преступление и наказание',
			'Война и мир',
			'Сто лет одиночества',
			'Маленький принц',
			'Анна Каренина',
			'Братья Карамазовы',
			'Гордость и предубеждение',
			'Убить пересмешника',
			'Великий Гэтсби',
			'Над пропастью во ржи',
			'Властелин колец',
			'Три товарища',
			'Идиот',
			'Евгений Онегин',
			'Мёртвые души',
			'Герой нашего времени',
			'Отцы и дети',
			'Собачье сердце',
			'Тихий Дон',
			'Доктор Живаго',
			'Обломов',
			'Капитанская дочка',
			'Горе от ума',
			'Бесы',
			'Ревизор',
			'Вишнёвый сад',
			'Двенадцать стульев',
			'Золотой телёнок',
			'Белая гвардия',
			'Улисс',
			'Процесс',
			'Замок',
			'Превращение',
			'Дон Кихот',
			'Гамлет',
			'Ромео и Джульетта',
			'Божественная комедия',
			'Илиада',
			'Одиссея',
			'Фауст',
			'Отверженные',
			'Собор Парижской Богоматери',
			'Граф Монте-Кристо',
			'Три мушкетёра',
			'Мадам Бовари',
			'Красное и чёрное',
			'Джейн Эйр',
			'Грозовой перевал',
			'Большие надежды',
			'Оливер Твист',
			'Моби Дик',
			'Приключения Тома Сойера',
			'Приключения Гекльберри Финна',
			'Портрет Дориана Грея',
			'Скотный двор',
			'О дивный новый мир',
			'451 градус по Фаренгейту',
			'Повелитель мух',
			'Над кукушкиным гнездом',
			'Уловка-22',
			'Бойня номер пять, или Крестовый поход детей',
			'Колыбель для кошки',
			'Старик и море',
			'По ком звонит колокол',
			'Прощай, оружие!',
			'Шум и ярость',
			'Гроздья гнева',
			'К востоку от рая',
			'Лолита',
			'Посторонний',
			'Чума',
			'Маятник Фуко',
			'Имя розы',
			'Парфюмер. История одного убийцы',
			'Степной волк',
			'Игра в бисер',
			'Сиддхартха',
			'Волшебная гора',
			'На западном фронте без перемен',
			'Триумфальная арка',
			'Жизнь взаймы',
			'Норвежский лес',
			'Кафка на пляже',
			'Цветы для Элджернона',
			'Хоббит, или Туда и обратно',
			'Дюна',
			'Основание',
			'Пикник на обочине',
			'Трудно быть богом',
			'Понедельник начинается в субботу',
			'Солярис',
			'Автостопом по галактике',
			'Гарри Поттер и философский камень',
			'Хроники Нарнии',
			'Алиса в Стране чудес',
			'Унесённые ветром',
			'Шантарам',
			'Книжный вор',
			'Бегущий за ветром',
			'Тень ветра',
			'Атлант расправил плечи',
			'Алхимик',
			'Мы',
			'Один день Ивана Денисовича',
			'Архипелаг ГУЛАГ',
			'Жизнь и судьба',
			'Лето Господне',
			'Котлован',
			'Чевенгур',
			'Дар',
			'Защита Лужина',
			'Отель «У погибшего альпиниста»'
		]
	},
	// ── Картины
	{
		slug: 'shedevry-zhivopisi',
		title: 'Шедевры живописи',
		description: 'Картины, которые знает каждый.',
		kind: ['painting'],
		works: [
			'Мона Лиза',
			'Звёздная ночь',
			'Девушка с жемчужной серёжкой',
			'Рождение Венеры',
			'Крик',
			'Тайная вечеря',
			'Ночной дозор',
			'Сад земных наслаждений',
			'Поцелуй',
			'Менины',
			'Герника',
			'Свобода, ведущая народ',
			'Девятый вал',
			'Утро в сосновом лесу',
			'Иван Грозный и сын его Иван 16 ноября 1581 года',
			'Явление Христа народу',
			'Боярыня Морозова',
			'Чёрный квадрат',
			'Американская готика'
		]
	},
	{
		slug: 'impressionizm',
		title: 'Импрессионизм',
		description: 'Моне, Ренуар, Дега — свет, воздух и мгновение.',
		kind: ['painting'],
		works: [
			'Впечатление. Восходящее солнце',
			'Руанский собор вечером',
			'Бал в Мулен де ла Галетт',
			'Завтрак гребцов',
			'Урок танцев',
			'Бульвар Монмартр в Париже',
			'Завтрак на траве',
			'Бар в «Фоли-Бержер»',
			'Мост Ватерлоо',
			'Абсент',
			'Олимпия'
		]
	}
];

/** Баннеры разделов: постеры — первые 6 работ подборки (у топов — свой список posters). */
const BANNERS = [
	{
		page: 'films',
		title: 'Топ-100 фильмов',
		subtitle: 'Рейтинг IMDb',
		link: '/films/top',
		text: 'Сто фильмов с лучшим рейтингом IMDb — от «Крёстного отца» до «Интерстеллара».',
		kind: ['movie'],
		posters: [
			'Крёстный отец|1972',
			'Побег из Шоушенка|1994',
			'Тёмный рыцарь|2008',
			'Криминальное чтиво|1994',
			'Интерстеллар|2014',
			'Бойцовский клуб|1999'
		]
	},
	{
		page: 'films',
		title: 'Ужасы, которые правда пугают',
		subtitle: 'Выбор редакции',
		link: '/collections/uzhasy-kotorye-pugayut'
	},
	{
		page: 'films',
		title: 'Научная фантастика',
		subtitle: 'Выбор редакции',
		link: '/collections/nauchnaya-fantastika'
	},
	{
		page: 'series',
		title: 'Топ-100 сериалов',
		subtitle: 'Рейтинг IMDb',
		link: '/series/top',
		text: 'Сто сериалов, которые стоит посмотреть, — от «Во все тяжкие» до «Шерлока».',
		kind: ['series'],
		posters: [
			'Во все тяжкие|2008',
			'Игра престолов|2011',
			'Чернобыль|2019',
			'Шерлок|2010',
			'Настоящий детектив|2014',
			'Острые козырьки|2013'
		]
	},
	{
		page: 'series',
		title: 'Криминальные сериалы',
		subtitle: 'Выбор редакции',
		link: '/collections/kriminalnye-serialy'
	},
	{
		page: 'series',
		title: 'Лучшее аниме',
		subtitle: 'Выбор редакции',
		link: '/collections/luchshee-anime'
	},
	{
		page: 'series',
		title: 'Аниме в тренде',
		subtitle: 'Выбор редакции',
		link: '/collections/anime-v-trende'
	},
	{
		page: 'books',
		title: 'Топ-100 книг',
		subtitle: 'Рейтинг читателей',
		link: '/books/top',
		text: 'Сто книг с лучшими оценками читателей — от классики до современной прозы.',
		kind: ['book'],
		posters: [
			'Мастер и Маргарита',
			'1984',
			'Преступление и наказание',
			'Маленький принц',
			'Война и мир',
			'Сто лет одиночества'
		]
	},
	{
		page: 'books',
		title: 'Фантастика и фэнтези',
		subtitle: 'Выбор редакции',
		link: '/collections/fantastika-i-fentezi-knigi'
	},
	{
		page: 'books',
		title: 'Русская классика',
		subtitle: 'Выбор редакции',
		link: '/collections/russkaya-klassika'
	},
	{
		page: 'games',
		title: 'Игры, ставшие классикой',
		subtitle: 'Выбор редакции',
		link: '/collections/igry-stavshie-klassikoy'
	},
	{
		page: 'games',
		title: 'RPG на сотни часов',
		subtitle: 'Выбор редакции',
		link: '/collections/rpg-na-sotni-chasov'
	},
	{
		page: 'paintings',
		title: 'Шедевры живописи',
		subtitle: 'Выбор редакции',
		link: '/collections/shedevry-zhivopisi'
	},
	{
		page: 'paintings',
		title: 'Импрессионизм',
		subtitle: 'Выбор редакции',
		link: '/collections/impressionizm'
	}
];

async function call(method, path, { token, body } = {}) {
	const res = await fetch(`${BASE}${path}`, {
		method,
		headers: {
			...(body ? { 'content-type': 'application/json' } : {}),
			...(token ? { authorization: `Bearer ${token}` } : {})
		},
		body: body ? JSON.stringify(body) : undefined
	});
	const text = await res.text();
	if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${text.slice(0, 200)}`);
	return text ? JSON.parse(text) : null;
}

async function login() {
	if (process.env.NEXUS_TOKEN) return process.env.NEXUS_TOKEN;
	const { NEXUS_LOGIN: login, NEXUS_PASSWORD: password } = process.env;
	if (!login || !password) throw new Error('нужны NEXUS_LOGIN и NEXUS_PASSWORD (или NEXUS_TOKEN)');
	return (await call('POST', '/api/v1/auth/login', { body: { login, password } })).access_token;
}

/** Слова раздела для «22 фильма». */
const WORDS = {
	movie: ['фильм', 'фильма', 'фильмов'],
	series: ['сериал', 'сериала', 'сериалов'],
	book: ['книга', 'книги', 'книг'],
	game: ['игра', 'игры', 'игр'],
	painting: ['картина', 'картины', 'картин']
};
const plural = (n, [one, few, many]) => {
	const d = n % 10;
	const h = n % 100;
	if (d === 1 && h !== 11) return one;
	if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
	return many;
};
/** «22 фильма · от «Сияния» до «Птичьего короба»» — смешанная подборка: «20 работ». */
function meta(items) {
	const kinds = new Set(items.map((e) => e.kind));
	const words = kinds.size === 1 ? WORDS[items[0].kind] : ['работа', 'работы', 'работ'];
	const n = items.length;
	const span = n > 1 ? ` · от «${items[0].title}» до «${items[n - 1].title}»` : '';
	return `${n} ${plural(n, words ?? ['работа', 'работы', 'работ'])}${span}`;
}
/** Первые 6 работ с обложкой — постеры баннера. */
const posterSlides = (items) =>
	items
		.filter((e) => e.cover_url)
		.slice(0, 6)
		.map((e) => ({ image_url: https(e.cover_url) ?? e.cover_url, title: e.title }));

const esc = (s) => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

/** Для сравнения названий: регистр, ё, кавычки, тире и пунктуация не важны. */
const norm = (s) =>
	String(s ?? '')
		.toLowerCase()
		.replaceAll('ё', 'е')
		.replace(/[«»"'’`.,:;!?·…–—-]/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

const yearOf = (e) =>
	Number(String(e.year ?? e.release_date ?? e.first_air_date ?? e.first_year ?? '').slice(0, 4)) ||
	null;

/**
 * Работа каталога по строке списка. Только точное совпадение названия (или оригинального),
 * при годе — ±1 год. Никакого «первый результат поиска»: лучше пропуск, чем чужая работа.
 */
async function find(kinds, line) {
	const [title, y] = line.split('|');
	const year = y ? Number(y) : null;
	const q = new URLSearchParams({ q: title, limit: '20' });
	for (const k of kinds) q.append('kind', k);
	const page = await call('GET', `/api/v1/catalog/search?${q}`);
	const want = norm(title);
	const hits = page.items.filter((e) => norm(e.title) === want || norm(e.original_title) === want);
	const fits = year ? hits.filter((e) => !yearOf(e) || Math.abs(yearOf(e) - year) <= 1) : hits;
	// Без года — самая популярная из одноимённых (поиск уже ранжирует).
	if (!fits[0] && DRY)
		hints.set(
			line,
			page.items.slice(0, 3).map((e) => `${e.title}${yearOf(e) ? ` (${yearOf(e)})` : ''}`)
		);
	return fits[0] ?? null;
}

/** Обложка для бэкенда — только https: свои (/covers/…) — от адреса сайта. */
function https(url) {
	if (!url) return null;
	if (url.startsWith('/')) url = `${BASE}${url}`;
	return url.startsWith('https://') ? url : null;
}

async function bySlug(slug) {
	try {
		const c = await call('GET', `/api/v1/social/collections/by-slug/${slug}`);
		return c?.id ? c : null;
	} catch {
		return null;
	}
}

/** Публичная, ещё не особая коллекция с таким названием (недоделка прошлого запуска). */
async function orphan(title) {
	const q = new URLSearchParams({ q: title, featured: 'false', limit: '20' });
	const page = await call('GET', `/api/v1/social/admin/collections?${q}`, { token });
	const list = Array.isArray(page) ? page : (page?.items ?? []);
	return list.find((c) => c.title === title) ?? null;
}

const token = DRY ? null : await login();
/** DRY: строка списка → что поиск нашёл вместо точного совпадения (подсказка для правки). */
const hints = new Map();
/** slug подборки → обложка первой работы (для баннеров). */
const covers = new Map();
let done = 0;

for (const [i, p] of PRESETS.entries()) {
	try {
		const items = [];
		const missing = [];
		for (const line of p.works) {
			const e = await find(p.kind, line);
			if (!e) missing.push(line);
			else if (!items.some((x) => x.slug === e.slug)) items.push(e);
		}
		if (p.limit) items.splice(p.limit);
		const cover = items.find((e) => https(e.cover_url));
		// Баннеру годится и http-обложка (бэкенд её принимает), «особой» — только https.
		const any = cover ?? items.find((e) => e.cover_url);
		if (any)
			covers.set(p.slug, {
				image: https(any.cover_url) ?? any.cover_url,
				posters: posterSlides(items),
				text: meta(items)
			});
		const note = missing
			.map(
				(m) =>
					`\n    не найдено: ${m}${hints.get(m)?.length ? ` → в каталоге: ${hints.get(m).join(' | ')}` : ' → в каталоге нет'}`
			)
			.join('');
		if (DRY) {
			console.log(`? ${p.slug}: ${items.length}/${p.works.length}${note}`);
			continue;
		}
		if (items.length < 6) {
			console.log(`- ${p.slug}: найдено только ${items.length} — пропуск${note}`);
			continue;
		}
		const was = await bySlug(p.slug);
		const c =
			was ??
			(await orphan(p.title)) ??
			(await call('POST', '/api/v1/social/collections', {
				token,
				body: { title: p.title, description: p.description, is_public: true }
			}));
		// Синхронизация: всё, чего нет в списке, — вон (там и «Коралина» из ужасов).
		const keep = new Set(items.map((e) => e.slug));
		for (const it of was?.items ?? [])
			if (!keep.has(it.entity.slug))
				await call('DELETE', `/api/v1/social/collections/${c.id}/items/${it.entity.slug}`, {
					token
				});
		for (const [position, e] of items.entries())
			await call('PUT', `/api/v1/social/collections/${c.id}/items/${e.slug}`, {
				token,
				body: { position }
			});
		await call('PUT', `/api/v1/social/admin/collections/${c.id}/featured`, {
			token,
			body: { slug: p.slug, position: 100 + i, ...(cover && { cover_url: https(cover.cover_url) }) }
		});
		done++;
		console.log(`+ ${p.slug}: ${items.length} работ${was ? ' (пересобрана)' : ''}${note}`);
	} catch (error) {
		console.log(`! ${p.slug}: ${error.message}`);
	}
}
console.log(`Подборки: готово ${done} из ${PRESETS.length}.`);

const existing = DRY
	? []
	: await call('GET', '/api/v1/catalog/admin/banners?limit=200', { token }).catch(() => null);
const banners = Array.isArray(existing) ? existing : (existing?.items ?? []);
let bn = 0;
for (const [i, b] of BANNERS.entries()) {
	try {
		const own = [];
		for (const w of b.posters ?? []) {
			const e = await find(b.kind, w);
			if (e) own.push(e);
		}
		const from = covers.get(b.link.split('/').pop());
		const slides = own.length ? posterSlides(own) : (from?.posters ?? []);
		const image = slides[0]?.image_url ?? from?.image;
		const text = b.text ?? from?.text ?? b.subtitle;
		if (!image) {
			console.log(`- баннер ${b.page}: ${b.title} — нет картинки`);
			continue;
		}
		if (DRY) {
			console.log(`? баннер ${b.page}: ${b.title} → ${b.link}`);
			continue;
		}
		const was = banners.find((x) => x.page === b.page && x.title === b.title);
		// html, а не image: у image сайт рисует одну картинку — заголовок попадает только в alt.
		const body = {
			kind: 'html',
			subtitle: b.subtitle,
			image_url: image,
			link_url: b.link,
			content_html: `<p>${esc(text)}</p>`,
			// Постеры витрины (BannerPosters на сайте): 3+ — баннер рисуется «стеной постеров».
			slides,
			buttons: [
				{
					label: b.link.endsWith('/top') ? 'Открыть топ' : 'Смотреть подборку',
					url: b.link,
					style: 'primary'
				}
			],
			position: i,
			is_active: true
		};
		if (was) await call('PATCH', `/api/v1/catalog/admin/banners/${was.id}`, { token, body });
		else
			await call('POST', '/api/v1/catalog/admin/banners', {
				token,
				body: { page: b.page, title: b.title, ...body }
			});
		bn++;
		console.log(`+ баннер ${b.page}: ${b.title}${was ? ' (обновлён)' : ''}`);
	} catch (error) {
		console.log(`! баннер ${b.page}: ${b.title}: ${error.message}`);
	}
}
// Баннеры разделов, сделанные в админке вручную («Драмы», «Авторское кино»): кадр 3:1 давал
// «одни головы». Если ведут на подборку — переводим в ту же витрину постеров. custom_html не
// трогаем: вернуть прежний вид — сменить kind обратно на custom в админке.
const ours = new Set(BANNERS.map((b) => `${b.page}:${b.title}`));
const PAGES = new Set(['films', 'series', 'books', 'games', 'paintings']);
for (const x of banners) {
	if (DRY || ours.has(`${x.page}:${x.title}`) || !PAGES.has(x.page)) continue;
	const slug = `${x.link_url ?? ''} ${x.custom_html ?? ''} ${x.content_html ?? ''}`.match(
		/\/collections\/([\w-]+)/
	)?.[1];
	const c = slug && (await bySlug(slug));
	const items = (c?.items ?? []).map((it) => it.entity);
	const slides = posterSlides(items);
	if (slides.length < 3) {
		console.log(`= баннер ${x.page}: ${x.title} — не подборка или мало обложек, не трогаю`);
		continue;
	}
	try {
		await call('PATCH', `/api/v1/catalog/admin/banners/${x.id}`, {
			token,
			body: {
				kind: 'html',
				subtitle: x.subtitle || 'Выбор редакции',
				image_url: slides[0].image_url,
				link_url: `/collections/${slug}`,
				content_html: `<p>${esc(c.description || meta(items))}</p>`,
				slides,
				buttons: [{ label: 'Смотреть подборку', url: `/collections/${slug}`, style: 'primary' }]
			}
		});
		console.log(`+ баннер ${x.page}: ${x.title} — витрина постеров`);
	} catch (error) {
		console.log(`! баннер ${x.page}: ${x.title}: ${error.message}`);
	}
}

// Старый баннер «Лучшее аниме» на /films (картинкой была картина) — переехал в /series.
for (const x of banners.filter((x) => x.page === 'films' && x.title === 'Лучшее аниме')) {
	await call('DELETE', `/api/v1/catalog/admin/banners/${x.id}`, { token });
	console.log('- баннер films: Лучшее аниме — удалён (переехал в /series)');
}
console.log(`Баннеры: готово ${bn} из ${BANNERS.length}.`);
