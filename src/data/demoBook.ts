import type { AppSettings, Book, WritingDayLog } from '../types/qalam';
import { countWords, getTodayKey } from '../utils/text';

export const COVER_BEYOND_SILENCE = '/src/assets/images/cover_beyond_silence_1797848935051.jpg';
export const COVER_AMBER_DUSK = '/src/assets/images/cover_amber_dusk_1797848934204.jpg';
export const PORTRAIT_ANNA = '/src/assets/images/char_anna_voronova_1797848934363.jpg';
export const PORTRAIT_ILYA = '/src/assets/images/char_ilya_sokolov_1797848934062.jpg';
export const PORTRAIT_MARTA = '/src/assets/images/char_marta_lind_1797848935342.jpg';
export const WORLD_LIGHTHOUSE = '/src/assets/images/world_lighthouse_station_1797848935686.jpg';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  dailyWordGoal: 500,
  editor: {
    fontFamily: 'literata',
    fontSize: 19,
    lineHeight: 1.8,
    maxWidth: 720,
  },
  reader: {
    fontFamily: 'literata',
    fontSize: 19,
    lineHeight: 1.85,
    maxWidth: 680,
    theme: 'match',
  },
  telegramInboxEnabled: true,
};

export function createDemoBook(): Book {
  const now = Date.now();
  const hour = 3_600_000;

  const ch1Html = `
    <p>Паром отошёл от материка на рассвете, когда вода в заливе ещё казалась тяжёлым свинцом. Анна стояла на верхней палубе, спрятав ладони в карманы шерстяного пальто, и смотрела, как за кормой медленно растворяются огни пристани.</p>
    <p>На Остенхольм редко ездили зимой. Почтовое судно заходило сюда дважды в неделю, оставляло ящики с провизией и забирало мешки с письмами, которые всё реже кто-то писал от руки. Но именно здесь, в старой акустической лаборатории при маяке, тридцать лет назад оборвалась переписка её матери.</p>
    <blockquote><p>«Если хочешь услышать то, что не было сказано вслух, слушай паузы между волнами», — значилось на последней открытке без обратного адреса.</p></blockquote>
    <p>Когда туман расступился, впереди показался серый каменный силуэт маяка. На деревянном пирсе её уже ждал человек в тёмном вязаном свитере — единственный, кто согласился открыть архив в январе.</p>
  `.trim();

  const ch2Html = `
    <p>Внутри маяка пахло солью, старой бумагой и сухим кедром. Илья Соколов расстелил на длинном дубовом столе три тонкие катушки магнитной ленты и поставил рядом латунный метроном.</p>
    <p>— Записи не маркированы датами, — сказал он негромко, словно в комнате спал кто-то ещё. — В девяносто четвёртом году станцию закрыли за неделю до зимнего шторма. Инструменты увезли, а плёнки оставили в свинцовом ящике под полом.</p>
    <p>Анна коснулась пальцами края одной из коробок. На выцветшей этикетке карандашом было выведено одно слово: <em>«Прилив»</em>.</p>
  `.trim();

  const ch3Html = `
    <p>Вечером ветер усилился, и дом Марты Линд на краю посёлка стал похож на корабль, бросивший якорь в темноте. Марта заварила травяной чай в глиняном чайнике и долго молчала, глядя в запотевшее окно.</p>
    <p>— Ваша мать не искала звуки моря, Анна, — произнесла она наконец. — Она пыталась доказать, что память пространства сохраняется в камне так же, как голос на плёнке.</p>
  `.trim();

  const ch4Html = `
    <p>Первая плёнка зашуршала в динамиках ровно в полночь. Сначала был только ровный низкий гул прибоя, потом — едва различимый шаг по деревянным ступеням и женский смех, который Анна никогда не слышала вживую, но узнала мгновенно.</p>
  `.trim();

  return {
    id: 'demo-beyond-silence',
    title: 'За гранью тишины',
    subtitle: 'Роман о памяти, звуках и северных островах',
    author: 'Личная рукопись',
    status: 'draft',
    archived: false,
    cover: { kind: 'image', url: COVER_BEYOND_SILENCE },
    targetWords: 45000,
    createdAt: now - 14 * 24 * hour,
    updatedAt: now - 2 * hour,
    timeSpentSeconds: 18400,
    parts: [
      { id: 'part-1', title: 'Часть I. Северный берег', order: 0, collapsed: false },
      { id: 'part-2', title: 'Часть II. Голос воды', order: 1, collapsed: false },
    ],
    chapters: [
      {
        id: 'ch-1',
        partId: 'part-1',
        title: 'Глава 1. Переправа в тумане',
        content: ch1Html,
        order: 0,
        wordCount: countWords(ch1Html),
        updatedAt: now - 2 * hour,
        versions: [
          {
            id: 'ver-1',
            createdAt: now - 26 * hour,
            title: 'Глава 1. Переправа в тумане',
            content:
              '<p>Паром отошёл от материка на рассвете. Анна стояла на палубе и смотрела в сторону далёкого маяка.</p>',
            wordCount: 16,
            label: 'Первый набросок',
          },
        ],
      },
      {
        id: 'ch-2',
        partId: 'part-1',
        title: 'Глава 2. Свинцовый ящик',
        content: ch2Html,
        order: 1,
        wordCount: countWords(ch2Html),
        updatedAt: now - 18 * hour,
        versions: [],
      },
      {
        id: 'ch-3',
        partId: 'part-1',
        title: 'Глава 3. Дом у обрыва',
        content: ch3Html,
        order: 2,
        wordCount: countWords(ch3Html),
        updatedAt: now - 48 * hour,
        versions: [],
      },
      {
        id: 'ch-4',
        partId: 'part-2',
        title: 'Глава 4. Ночная запись',
        content: ch4Html,
        order: 0,
        wordCount: countWords(ch4Html),
        updatedAt: now - 72 * hour,
        versions: [],
      },
    ],
    characters: [
      {
        id: 'char-anna',
        name: 'Анна Воронова',
        role: 'Главная героиня · Архитектор звука',
        shortDescription:
          'Тридцать два года. Приезжает на остров Остенхольм, чтобы разобрать архив матери и понять причину её исчезновения.',
        avatarUrl: PORTRAIT_ANNA,
        updatedAt: now - 6 * hour,
        gallery: [PORTRAIT_ANNA],
        sections: {
          biography:
            'Выросла в приморском городе у бабушки после того, как мать уехала в зимнюю экспедицию 1994 года и не вернулась.',
          appearance:
            'Тёмные волосы до плеч, спокойный внимательный взгляд, тёмно-серое шерстяное пальто, тонкие механические часы на кожаном ремешке.',
          personality:
            'Сдержанная, наблюдательная, привыкла воспринимать мир через слух и оттенки тишины. Не любит поспешных выводов.',
          motivation:
            'Найти подлинные записи эксперимента 1994 года и отделить семейную легенду от реальных событий.',
          relationshipsText:
            'С Ильёй Соколовым — осторожное доверие; к Марте Линд относится с тихим почтением и сомнением.',
          arc:
            'От стремления всё рационализировать и каталогизировать — к принятию незавершённости прошлого.',
          appearances: 'Главы 1, 2, 3, 4',
          notes: 'Важно показать её привычку прислушиваться к фоновому шуму помещений.',
        },
      },
      {
        id: 'char-ilya',
        name: 'Илья Соколов',
        role: 'Смотритель маяка и архивариус',
        shortDescription:
          'Сорок три года. Бывший океанолог, живущий на острове последние шесть лет и охраняющий старую станцию.',
        avatarUrl: PORTRAIT_ILYA,
        updatedAt: now - 24 * hour,
        gallery: [PORTRAIT_ILYA],
        sections: {
          biography:
            'Ушёл из университетской лаборатории после личной утраты. Принял должность смотрителя, чтобы восстановить старую аппаратуру.',
          appearance:
            'Короткая седеющая борода, тёмно-синий вязаный свитер с высоким воротом, спокойные уверенные движения.',
          personality:
            'Неразговорчив, точен в деталях, но за внешней отстранённостью скрывает глубокую преданность острову.',
          motivation:
            'Сохранить архив от забвения и не допустить, чтобы сенсационные слухи разрушили покой жителей.',
          relationshipsText: 'Давний друг Марты Линд. В Анне видит не гостью, а человека, способного услышать.',
          arc: 'Решается передать Анне закрытую часть свинцового ящика.',
          appearances: 'Главы 1, 2, 4',
          notes: 'Никогда не пользуется мобильной связью на территории маяка.',
        },
      },
      {
        id: 'char-marta',
        name: 'Марта Линд',
        role: 'Хранительница памяти острова',
        shortDescription:
          'Шестьдесят четыре года. Работала ассистенткой в акустической станции зимой 1994 года.',
        avatarUrl: PORTRAIT_MARTA,
        updatedAt: now - 36 * hour,
        gallery: [PORTRAIT_MARTA],
        sections: {
          biography:
            'Родилась на Остенхольме, всю жизнь вела дневник наблюдений за приливами и погодой.',
          appearance:
            'Серебристые волосы, собранные в мягкий пучок, светлая льняная рубашка, тёплая улыбка.',
          personality:
            'Мудрая, дипломатичная, умеет говорить полунамёками, оставляя собеседнику право догадаться самому.',
          motivation:
            'Защитить тайну последней ночи эксперимента, пока Анна не будет готова к правде.',
          relationshipsText: 'Была близкой подругой матери Анны.',
          arc: 'В финале первой части открывает доступ к своему личному дневнику.',
          appearances: 'Глава 3',
          notes: 'В сценах с ней всегда присутствует тёплый свет лампы и звук чайника.',
        },
      },
    ],
    storylines: [
      { id: 'sl-main', name: 'Основная линия', color: '#007AFF' },
      { id: 'sl-past', name: 'Тайна 1994 года', color: '#8E8E93' },
    ],
    storyNodes: [
      {
        id: 'group-act1',
        type: 'storyGroup',
        position: { x: 40, y: 40 },
        style: { width: 640, height: 300 },
        data: {
          kind: 'group',
          title: 'Завязка · Прибытие на остров',
          body: 'Зимний переезд и погружение в атмосферу Остенхольма',
        },
      },
      {
        id: 'node-1',
        type: 'storyCard',
        position: { x: 70, y: 110 },
        data: {
          kind: 'scene',
          title: 'Переправа на рассвете',
          body: 'Анна прибывает на пароме. Первое знакомство с туманом, открыткой матери и одиноким пирсом.',
          storylineId: 'sl-main',
          chapterId: 'ch-1',
          dateLabel: 'День 1 · Утро',
        },
      },
      {
        id: 'node-2',
        type: 'storyCard',
        position: { x: 370, y: 110 },
        data: {
          kind: 'scene',
          title: 'Вскрытие свинцового ящика',
          body: 'Илья показывает немаркированные плёнки. На одной из коробок слово «Прилив».',
          storylineId: 'sl-main',
          chapterId: 'ch-2',
          dateLabel: 'День 1 · Полдень',
        },
      },
      {
        id: 'node-3',
        type: 'storyCard',
        position: { x: 220, y: 390 },
        data: {
          kind: 'scene',
          title: 'Разговор с Мартой Линд',
          body: 'Упоминание эксперимента по акустической памяти камня. Намёк на шторм девяносто четвёртого.',
          storylineId: 'sl-past',
          chapterId: 'ch-3',
          dateLabel: 'День 1 · Вечер',
        },
      },
      {
        id: 'node-note-1',
        type: 'storyNote',
        position: { x: 560, y: 390 },
        data: {
          kind: 'note',
          title: 'Идея ритма',
          body: 'Каждую главу первой части начинать с короткой звуковой детали — скрип каната, метроном, кипение воды.',
        },
      },
    ],
    storyEdges: [
      { id: 'e-1-2', source: 'node-1', target: 'node-2', label: 'Встреча на пирсе' },
      { id: 'e-2-3', source: 'node-2', target: 'node-3', label: 'Первая зацепка' },
    ],
    timelineEvents: [
      {
        id: 'tl-1',
        title: 'Закрытие акустической лаборатории',
        dateLabel: 'Январь 1994',
        description: 'Во время сильного зимнего шторма станция прекращает работу, а архив запечатывают под полом.',
        storylineId: 'sl-past',
        order: 0,
      },
      {
        id: 'tl-2',
        title: 'Прибытие Анны на Остенхольм',
        dateLabel: '14 января · Утро',
        description: 'Почтовый паром доставляет Анну на остров с единственной открыткой матери.',
        storylineId: 'sl-main',
        chapterId: 'ch-1',
        order: 1,
      },
      {
        id: 'tl-3',
        title: 'Обнаружение катушки «Прилив»',
        dateLabel: '14 января · День',
        description: 'Илья передаёт Анне первые магнитные ленты из свинцового ящика.',
        storylineId: 'sl-main',
        chapterId: 'ch-2',
        order: 2,
      },
      {
        id: 'tl-4',
        title: 'Первое прослушивание в полночь',
        dateLabel: '14 января · Полночь',
        description: 'В динамиках звучит голос, который Анна узнаёт с первой секунды.',
        storylineId: 'sl-main',
        chapterId: 'ch-4',
        order: 3,
      },
    ],
    worldCategories: ['Локации', 'Организации', 'История', 'Культуры', 'Технологии', 'Предметы', 'Термины'],
    worldArticles: [
      {
        id: 'wa-lighthouse',
        title: 'Маяк Остенхольм',
        category: 'Локации',
        summary: 'Каменный маяк XIX века на северной оконечности архипелага и пристроенная к нему лаборатория.',
        coverImage: WORLD_LIGHTHOUSE,
        content:
          '<p>Построен в 1884 году из серого местного гранита. Нижний ярус соединяется с деревянным пирсом, куда дважды в неделю подходит почтовый катер.</p><p>В 1978 году в боковом крыле оборудовали звукоизолированную комнату для записи низкочастотных колебаний моря, известную среди местных как [[Архив звуков]].</p>',
        linkedIds: ['wa-archive', 'char-ilya'],
        updatedAt: now - 12 * hour,
      },
      {
        id: 'wa-archive',
        title: 'Архив звуков',
        category: 'Организации',
        summary: 'Закрытая исследовательская группа, изучавшая распространение звука в прибрежных скалах.',
        content:
          '<p>Финансировалась метеорологическим институтом до зимы 1994 года. В штате работали всего четверо специалистов, включая [[Марту Линд]] и мать Анны.</p>',
        linkedIds: ['wa-lighthouse', 'wa-winter1994'],
        updatedAt: now - 30 * hour,
      },
      {
        id: 'wa-winter1994',
        title: 'Зима 1994 года',
        category: 'История',
        summary: 'Аномальный январский шторм, после которого станцию законсервировали.',
        content:
          '<p>С 12 по 19 января остров был полностью отрезан от материка. Журналы наблюдений за эти семь дней пропали из официального отчёта.</p>',
        linkedIds: ['wa-archive', 'wa-resonance'],
        updatedAt: now - 40 * hour,
      },
      {
        id: 'wa-resonance',
        title: 'Резонанс прилива',
        category: 'Термины',
        summary: 'Низкочастотный гул в гранитных гротах острова, возникающий перед резкой сменой давления.',
        content:
          '<p>Явление, при котором волна, входящая в подводную пещеру под маяком, усиливает отражённый звук на частоте ниже порога слышимости.</p>',
        linkedIds: ['wa-lighthouse', 'wa-winter1994'],
        updatedAt: now - 50 * hour,
      },
    ],
    worldConnections: [
      { id: 'wc-1', fromId: 'wa-lighthouse', toId: 'wa-archive', label: 'Базируется внутри' },
      { id: 'wc-2', fromId: 'wa-archive', toId: 'wa-winter1994', label: 'Закрыт после' },
      { id: 'wc-3', fromId: 'wa-resonance', toId: 'wa-lighthouse', label: 'Фиксируется у' },
    ],
    notes: [
      {
        id: 'note-1',
        title: 'Атмосфера первой сцены',
        kind: 'idea',
        body: 'Подчеркнуть контраст между холодным металлом палубы и сухим теплом маяка. Не объяснять прошлое сразу — дать только детали.',
        checklist: [],
        tags: ['атмосфера', 'глава-1'],
        pinned: true,
        archived: false,
        createdAt: now - 72 * hour,
        updatedAt: now - 5 * hour,
      },
      {
        id: 'note-2',
        title: 'Реплика для второй встречи с Ильёй',
        kind: 'dialogue',
        body: '— Вы правда верите, что лента помнит больше, чем люди?\n— Лента не умеет придумывать оправдания.',
        checklist: [],
        tags: ['диалоги'],
        pinned: false,
        archived: false,
        createdAt: now - 48 * hour,
        updatedAt: now - 20 * hour,
      },
      {
        id: 'note-3',
        title: 'Проверить детали первой части',
        kind: 'checklist',
        body: 'Короткий список фактов для сверки перед редактурой.',
        checklist: [
          { id: 'chk-1', text: 'Уточнить расписание зимнего парома', done: true },
          { id: 'chk-2', text: 'Сверить модель катушечного магнитофона 90-х', done: false },
          { id: 'chk-3', text: 'Добавить упоминание часов Анны в третьей главе', done: false },
        ],
        tags: ['фактчек'],
        pinned: false,
        archived: false,
        createdAt: now - 30 * hour,
        updatedAt: now - 10 * hour,
      },
      {
        id: 'note-4',
        title: 'Быстрая мысль по дороге',
        kind: 'inbox',
        body: 'Что если в конце второй части Анна находит на плёнке не голос матери, а собственный детский смех из лета 93-го?',
        checklist: [],
        tags: ['входящие', 'финал'],
        pinned: false,
        archived: false,
        createdAt: now - 4 * hour,
        updatedAt: now - 4 * hour,
      },
    ],
  };
}

export function createDemoWritingLogs(): Record<string, WritingDayLog> {
  const logs: Record<string, WritingDayLog> = {};
  const counts = [320, 540, 610, 0, 480, 720, 510, 430, 0, 650, 590, 420, 680, 340];
  const today = new Date();
  counts.forEach((words, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (counts.length - 1 - idx));
    const key = getTodayKey(d);
    if (words > 0) {
      logs[key] = {
        date: key,
        wordsWritten: words,
        minutesSpent: Math.round(words / 18),
      };
    }
  });
  return logs;
}
