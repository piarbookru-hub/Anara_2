(function () {
  'use strict';

  var LANGS = ['ru', 'it', 'fr'];
  var STORAGE_KEY = 'anara_lang';
  var current = 'ru';
  var initialized = false;
  var textStore = new WeakMap();
  var attrStore = new WeakMap();
  var missing = {};
  var aq = null;

  var META = {
    ru: {
      title: 'AnArA — couture-ателье | Индивидуальные платья',
      desc: 'AnArA — couture-ателье Анары Кастеевой: индивидуальные платья, премиальные ткани Италии и Франции, ручной пошив.',
      ogTitle: 'AnArA — couture-ателье | Индивидуальные платья',
      ogDesc: 'AnArA — couture-ателье Анары Кастеевой: индивидуальные платья, премиальные ткани Италии и Франции, ручной пошив.',
      ogAlt: 'AnArA — couture-ателье Анары Кастеевой',
      locale: 'ru_RU',
      privacy: 'privacy_policy_ru/'
    },
    it: {
      title: 'AnArA — Atelier Couture | Abiti su misura in pregiati tessuti italiani e francesi | Ordini online',
      desc: 'AnArA — atelier couture di Anara Kasteeva: abiti su misura, tessuti pregiati italiani e francesi, confezione artigianale.',
      ogTitle: 'AnArA — Atelier Couture | Abiti su misura',
      ogDesc: 'AnArA — atelier couture di Anara Kasteeva: abiti su misura, tessuti pregiati italiani e francesi, confezione artigianale.',
      ogAlt: 'AnArA — Atelier Couture di Anara Kasteeva',
      locale: 'it_IT',
      privacy: 'privacy_policy_it/'
    },
    fr: {
      title: 'AnArA — Atelier Couture | Robes sur mesure en tissus italiens et français | Commande en ligne',
      desc: 'AnArA — atelier couture d’Anara Kasteeva : robes sur mesure, tissus précieux italiens et français, confection artisanale.',
      ogTitle: 'AnArA — Atelier Couture | Robes sur mesure',
      ogDesc: 'AnArA — atelier couture d’Anara Kasteeva : robes sur mesure, tissus précieux italiens et français, confection artisanale.',
      ogAlt: 'AnArA — Atelier Couture d’Anara Kasteeva',
      locale: 'fr_FR',
      privacy: 'privacy_policy_fr/'
    }
  };

  var FR_QUOTE = '« La beauté est le premier bien de l’être humain, et lorsqu’un homme perd le sens de la beauté, toute civilisation est en danger. »';

  var T = {
    'AnArA — couture-ателье | Индивидуальные платья': { it: 'AnArA — Atelier Couture | Abiti su misura', fr: 'AnArA — Atelier Couture | Robes sur mesure' },
    'Мы используем cookie, чтобы сайт работал корректно и становился лучше.': { it: 'Utilizziamo i cookie per garantire il corretto funzionamento del sito e migliorare la tua esperienza.', fr: 'Nous utilisons des cookies afin d’assurer le bon fonctionnement du site et d’améliorer votre expérience.' },
    'Связаться': { it: 'Contattaci', fr: 'Contact' },
    'О дизайнере': { it: 'La designer', fr: 'La créatrice' },
    'Коллекции': { it: 'Collezioni', fr: 'Collections' },
    'Услуги': { it: 'Servizi', fr: 'Services' },
    'Ткани': { it: 'Tessuti', fr: 'Tissus' },
    'Процесс': { it: 'Il processo', fr: 'Processus' },
    'Медиа': { it: 'Media', fr: 'Médias' },
    'Контакты': { it: 'Contatti', fr: 'Contacts' },
    'Наши преимущества': { it: 'Perché AnArA', fr: 'Nos atouts' },
    'Преимущества': { it: 'Perché AnArA', fr: 'Nos atouts' },
    'Ткани и фурнитура': { it: 'Tessuti e dettagli', fr: 'Tissus et finitions' },
    'Процесс работы': { it: 'Il processo', fr: 'Processus' },
    'AnArA — couture-ателье индивидуальных платьев': { it: 'AnArA — atelier couture di abiti su misura', fr: 'AnArA — atelier couture de robes sur mesure' },
    'ОСНОВНЫЕ ЭТАПЫ КАРЬЕРЫ:': { it: 'PRINCIPALI TAPPE PROFESSIONALI:', fr: 'PRINCIPALES ÉTAPES PROFESSIONNELLES :' },
    'Профессиональная модель с 14 лет': { it: 'Modella professionista dall’età di 14 anni', fr: 'Mannequin professionnel depuis l’âge de 14 ans' },
    'Участница национальных туров и показов': { it: 'Partecipante ai tour nazionali e alle sfilate', fr: 'Participante aux tournées nationales et aux défilés' },
    'Публикации в': { it: 'Pubblicazioni su', fr: 'Publications dans' },
    'и': { it: 'e', fr: 'et' },
    'Публикации в японских и итальянских fashion-изданиях': { it: 'Pubblicazioni su riviste di moda giapponesi e italiane', fr: 'Publications dans des magazines de mode japonais et italiens' },
    'Работа моделью в': { it: 'Esperienza come modella in', fr: 'Carrière de mannequin au' },
    'Казахстане, Италии и Монте-Карло': { it: 'Kazakistan, Italia e Monte Carlo', fr: 'Kazakhstan, en Italie et à Monte-Carlo' },
    'Участие в показах французского дома': { it: 'Partecipazione alle sfilate della maison francese', fr: 'Participation aux défilés de la maison française' },
    'Модель для проектов': { it: 'Modella per i progetti', fr: 'Mannequin pour les projets' },
    'Роль в итальянском художественном фильме': { it: 'Ruoli in film italiani', fr: 'Rôles dans les films italiens' },
    '"Данте Проект" (Italy)': { it: '«Dante Project» (Italia)', fr: '«Dante Project» (Italie)' },
    ', участие в фильме про декабрьские события 1986 года "': { it: ', partecipazione al film “', fr: ', participation au film « ' },
    'Аллажар"': { it: 'Allazhar”', fr: 'Allazhar »' },
    '(Казахфильм)': { it: '(Kazakhfilm)', fr: '(Kazakhfilm)' },
    'Работа в галерее': { it: 'Collaborazione con la galleria', fr: 'Collaboration avec la galerie' },
    'OntoArte Антонио Менегетти (Milan)': { it: 'OntoArte di Antonio Meneghetti (Milano)', fr: 'OntoArte d’Antonio Meneghetti (Milan)' },
    'Выпускница': { it: 'Diplomata presso', fr: 'Formée à' },
    'Fashion Stylist творческого объединения и клуба': { it: 'Fashion Stylist dell’associazione creativa e del club', fr: 'Fashion Stylist au sein de l’association créative et du club' },
    '«Пилот» (Алматы)': { it: '«Pilot» (Almaty)', fr: '« Pilot » (Almaty)' },
    'Разработка сценических образов для музыкантов и артистов:': { it: 'Ideazione di immagini sceniche per musicisti e artisti:', fr: 'Création d’images scéniques pour des musiciens et artistes :' },
    'Жанна Саттарова, Уркер, ЛиЛу': { it: 'Zhanna Sattarova, Urker, LiLu', fr: 'Zhanna Sattarova, Urker, LiLu' },
    'и др.': { it: 'e altri', fr: 'et autres' },
    'Создание униформы для клубов Алматы:': { it: 'Creazione di uniformi per club di Almaty:', fr: 'Création d’uniformes pour des clubs d’Almaty :' },
    'Основатель': { it: 'Fondatrice di', fr: 'Fondatrice de l’' },
    'Представила Казахстан на': { it: 'Ha rappresentato il Kazakistan alla', fr: 'Représentante du Kazakhstan à la' },
    'в 2018 году (Russia)': { it: 'nel 2018 (Russia)', fr: 'en 2018 (Russie)' },
    'Проведение мастер-классов по дизайну и моде': { it: 'Conduzione di masterclass dedicate al design e alla moda', fr: 'Animation de masterclasses dédiées au design et à la mode' },
    'Я выросла в Алматы в семье, где культура, искусство и творчество были частью жизни нескольких поколений.': { it: 'Sono cresciuta ad Almaty in una famiglia in cui la cultura, l’arte e la creatività hanno fatto parte della vita di diverse generazioni.', fr: 'J’ai grandi à Almaty dans une famille où la culture, l’art et la créativité faisaient partie de la vie de plusieurs générations.' },
    'Мой дед, Балтабай Адамбаев, посвятил свою жизнь литературе и изучению казахской культуры. Мой отец, Арсен Баянов, музыкант легендарной группы «Дос-Мукасан», познакомил меня с миром искусства, музыки и творческой среды Алматы. Любовь к дизайну пришла ко мне через женщин моей семьи — через шитьё, ткани и мастерство создания одежды.': { it: 'Mio nonno, Baltabay Adambaev, ha dedicato la sua vita alla letteratura e allo studio della cultura kazaka. Mio padre, Arsen Bayanov, musicista del leggendario gruppo «Dos-Mukasan», mi ha introdotta al mondo dell’arte, della musica e dell’ambiente creativo di Almaty. L’amore per il design è arrivato attraverso le donne della mia famiglia: attraverso il cucito, i tessuti e l’arte della creazione di abiti.', fr: 'Mon grand-père, Baltabay Adambaev, a consacré sa vie à la littérature et à l’étude de la culture kazakhe. Mon père, Arsen Bayanov, musicien du groupe légendaire «Dos-Mukasan», m’a initiée au monde de l’art, de la musique et de l’univers créatif d’Almaty. Mon amour pour le design est né grâce aux femmes de ma famille — à travers la couture, les tissus et l’art de créer des vêtements.' },
    'Мой путь в моде начался как путь профессиональной модели. Я работала с ведущими казахстанскими дизайнерами, участвовала в международных проектах, публиковалась в': { it: 'Il mio percorso nella moda è iniziato come modella professionista. Ho lavorato con i più importanti designer kazaki, partecipato a progetti internazionali, pubblicato su', fr: 'Mon parcours dans la mode a commencé en tant que mannequin professionnel. J’ai travaillé avec les plus grands designers kazakhs, participé à des projets internationaux, été publiée dans' },
    'и сотрудничала с французским домом': { it: 'e collaborato con la maison francese', fr: 'et collaboré avec la maison française' },
    'Позже я продолжила обучение в Италии, изучая искусство, дизайн и психологию. На протяжении жизни меня сопровождали разные формы творчества — музыка, кино, живопись и мода. Однако именно мода стала моим главным языком самовыражения.': { it: 'Successivamente ho proseguito i miei studi in Italia, approfondendo l’arte, il design e la psicologia. Nel corso della mia vita sono stata accompagnata da diverse forme di espressione creativa — la musica, il cinema, la pittura e la moda. Tuttavia, è stata proprio la moda a diventare il mio linguaggio principale di espressione personale.', fr: 'Plus tard, j’ai poursuivi mes études en Italie, en approfondissant mes connaissances dans les domaines de l’art, du design et de la psychologie. Tout au long de ma vie, différentes formes de créativité m’ont accompagnée — la musique, le cinéma, la peinture et la mode. Cependant, c’est la mode qui est devenue mon principal langage d’expression.' },
    'В Милане мне довелось работать в галерее': { it: 'A Milano ho avuto l’opportunità di lavorare presso la galleria', fr: 'À Milan, j’ai eu l’opportunité de travailler à la galerie' },
    'OntoArte Антонио Менегетти': { it: 'OntoArte di Antonio Meneghetti', fr: 'OntoArte d’Antonio Meneghetti' },
    'рядом со знаменитым театром': { it: 'accanto al celebre teatro', fr: 'située à proximité du célèbre théâtre' },
    '«Ла Скала»': { it: 'La Scala', fr: 'La Scala' },
    '. Эта среда дала мне возможность соприкоснуться с миром искусства, философии и творческого поиска.': { it: '. Questo ambiente mi ha permesso di entrare in contatto con il mondo dell’arte, della filosofia e della ricerca creativa.', fr: '. Cet environnement m’a permis d’entrer en contact avec le monde de l’art, de la philosophie et de la recherche créative.' },
    'Сегодня я создаю': { it: 'Oggi sto creando', fr: 'Aujourd’hui, je crée' },
    '— авторское ателье, где каждая модель рождается из идеи, рисунка, ткани и индивидуальной работы с человеком.': { it: '— un atelier d’autore in cui ogni modello nasce da un’idea, da un disegno, dalla scelta del tessuto e da un lavoro individuale con la persona.', fr: '— un atelier d’auteur où chaque modèle naît d’une idée, d’un dessin, d’un tissu et d’un travail personnalisé avec chaque personne.' },
    'Красота — это первое благо человека, и когда человек теряет измерение красоты, любая цивилизация находится в опасности.': { it: 'La bellezza è il primo bene dell’uomo, e quando l’uomo perde la dimensione del bello, ogni civiltà è in pericolo.', fr: FR_QUOTE },
    'А. Менегетти': { it: 'A. Meneghetti', fr: 'A. Meneghetti' },
    'НОВЫЕ КОЛЛЕКЦИИ Atelier Anara': { it: 'NUOVE COLLEZIONI DI ATELIER ANARA', fr: 'NOUVELLES COLLECTIONS D’ATELIER ANARA' },
    '— независимый бренд одежды и аксессуаров, основанный дизайнером Анарой Баяновой.': { it: '— un marchio indipendente di abbigliamento e accessori fondato dalla designer Anara Bayanova.', fr: '— une marque indépendante de vêtements et d’accessoires fondée par la designer Anara Bayanova.' },
    'Коллекции создаются на пересечении европейского savoir-faire и степной культуры.': { it: 'Le collezioni nascono dall’incontro tra il savoir-faire europeo e la cultura delle steppe.', fr: 'Les collections naissent à la rencontre du savoir-faire européen et de la culture des steppes.' },
    'Каждая коллекция — история свободы, женственности и элегантности.': { it: 'Ogni collezione racconta una storia di libertà, femminilità ed eleganza.', fr: 'Chaque collection raconte une histoire de liberté, de féminité et d’élégance.' },
    'Мы создаём не просто одежду,': { it: 'Non creiamo semplicemente abiti,', fr: 'Nous ne créons pas simplement des vêtements,' },
    'а наряды, которые становятся частью вашей истории.': { it: 'ma capi che diventano parte della vostra storia.', fr: 'mais des pièces qui deviennent une partie de votre histoire.' },
    'НАШИ ПРЕИМУЩЕСТВА': { it: 'PERCHÉ ANARA', fr: 'NOS ATOUTS' },
    'Удалённый пошив': { it: 'Confezione a distanza', fr: 'Confection à distance' },
    'Возможность удалённого пошива без посещения ателье': { it: 'Possibilità di confezione a distanza senza recarsi in atelier', fr: 'Possibilité de confection sur mesure à distance, sans déplacement à l’atelier' },
    'Премиальные ткани': { it: 'Tessuti pregiati', fr: 'Tissus haut de gamme' },
    'Ткани и фурнитура из Италии, Франции, Испании и Японии': { it: 'Tessuti e finiture pregiati provenienti da Italia, Francia, Spagna e Giappone', fr: 'Tissus et finitions haut de gamme provenant d’Italie, de France, d’Espagne et du Japon' },
    'Мастера Милана и Парижа': { it: 'Artigiani di Milano e Parigi', fr: 'Artisans de Milan et Paris' },
    'Работа с мастерами в Милане и Париже': { it: 'Collaborazione con maestri artigiani a Milano e Parigi', fr: 'Collaboration avec des artisans d’exception à Milan et à Paris' },
    'Полное сопровождение': { it: 'Assistenza completa', fr: 'Accompagnement complet' },
    'От идеи до готового изделия — на каждом этапе': { it: 'Dall’idea al capo finito — in ogni fase', fr: 'De l’idée au vêtement final — à chaque étape' },
    'Каждый заказ — это уникальный проект, разработанный лично для вас.': { it: 'Ogni ordine è un progetto unico, sviluppato personalmente per voi.', fr: 'Chaque commande est un projet unique, conçu spécialement pour vous.' },
    'У НАС ВЫ МОЖЕТЕ ЗАКАЗАТЬ': { it: 'DA NOI POTETE ORDINARE', fr: 'CE QUE VOUS POUVEZ COMMANDER CHEZ NOUS' },
    'Женская одежда': { it: 'Abbigliamento femminile', fr: 'Vêtements femme' },
    'Мужская одежда': { it: 'Abbigliamento maschile', fr: 'Vêtements homme' },
    'Аксессуары для дома': { it: 'Accessori per la casa', fr: 'Accessoires pour la maison' },
    'ТКАНИ И ФУРНИТУРА': { it: 'TESSUTI E FINITURE', fr: 'TISSUS ET FINITIONS' },
    'В каждом наряде AnArA используются редкие и тщательно отобранные ткани, найденные вручную на международных выставках в': { it: 'In ogni creazione AnArA vengono utilizzati tessuti rari e accuratamente selezionati, scelti personalmente durante fiere internazionali a', fr: 'Dans chaque création AnArA, nous utilisons des tissus rares et soigneusement sélectionnés, choisis personnellement lors de salons internationaux à' },
    'Милане и Париже': { it: 'Milano e Parigi', fr: 'Milan et à Paris' },
    '. Мы изучаем десятки коллекций, чтобы выбрать именно те материалы, которые обладают совершенством фактуры, глубиной цвета и идеальным поведением в движении. Многие из них создаются на тех же мануфактурах, которые поставляют ткани для домов': { it: '. Studiamo decine di collezioni per selezionare i materiali che si distinguono per perfezione della texture, profondità del colore e comportamento impeccabile nel movimento. Molti di essi provengono dalle stesse manifatture che riforniscono le maison di', fr: '. Nous étudions des dizaines de collections afin de retenir des matières qui se distinguent par la perfection de leur texture, la profondeur de leur couleur et une tenue irréprochable en mouvement. Nombre d’entre elles proviennent des mêmes manufactures qui fournissent les maisons de' },
    'Каждый отрез — это не просто материал, а результат мастерства и традиций, передаваемых поколениями. То, что вы видите в готовом изделии, начинается здесь: с поиска, прикосновения, выбора и мгновения, когда ткань отвечает взаимностью.': { it: 'Ogni taglio non è semplicemente un materiale, ma il risultato di maestria e tradizioni tramandate nel tempo. Ciò che vedete nel capo finito nasce qui: dalla ricerca, dal contatto, dalla scelta e da quell’istante in cui il tessuto risponde, creando un dialogo autentico.', fr: 'Chaque métrage n’est pas simplement un matériau, mais le fruit d’un savoir-faire et de traditions transmises de génération en génération. Ce que vous découvrez dans la pièce finale commence ici : par la recherche, le toucher, le choix et cet instant précis où le tissu répond et crée un véritable dialogue.' },
    'Мы сотрудничаем с ведущими европейскими поставщиками тканей, чьи коллекции используются домами': { it: 'Collaboriamo con i principali fornitori europei di tessuti, le cui collezioni sono utilizzate dalle maison di', fr: 'Nous collaborons avec des fournisseurs européens de premier plan, dont les collections sont utilisées par les maisons de' },
    'и независимыми дизайнерскими ателье. Наши партнёры – это': { it: 'e da atelier di design indipendenti. I nostri partner sono', fr: 'et les ateliers de création indépendants. Nos partenaires sont' },
    'мануфактуры с многолетней историей, безупречной репутацией и вниманием к качеству': { it: 'manifatture con una lunga tradizione, una reputazione impeccabile e un’attenzione costante alla qualità', fr: 'des manufactures à l’histoire riche, à la réputation irréprochable et à l’attention constante portée à la qualité' },
    'на каждом этапе производства. Мы выбираем поставщиков, разделяющих наш подход к материалу как к основе будущего произведения.': { it: 'in ogni fase della produzione. Selezioniamo fornitori che condividono il nostro approccio al materiale come fondamento di una futura creazione.', fr: 'à chaque étape de production. Nous sélectionnons des fournisseurs qui partagent notre vision du matériau comme fondement de toute création future.' },
    '– один из ведущих европейских поставщиков тканей класса haute couture с историей, начинающейся в 1940 году. Особое внимание бренд уделяет исследованию фактур, цветов и развитию текстильных трендов, выступая не только поставщиком, но и активным участником fashion-индустрии. Именно этот осознанный и исследовательский подход к материалу делает': { it: '– uno dei principali fornitori europei di tessuti di alta moda, con una storia che inizia nel 1940. Il brand dedica particolare attenzione allo studio delle texture, dei colori e allo sviluppo delle tendenze tessili, affermandosi non solo come fornitore, ma come protagonista attivo dell’industria fashion. Questo approccio consapevole e orientato alla ricerca rende', fr: '– l’un des principaux fournisseurs européens de tissus de haute couture, avec une histoire qui débute en 1940. La maison accorde une importance particulière à la recherche des textures, des couleurs et au développement des tendances textiles, s’affirmant non seulement comme fournisseur, mais aussi comme acteur engagé de l’industrie de la mode. Cette approche consciente et tournée vers la recherche fait de' },
    'одним из наших ключевых партнёров.': { it: 'uno dei nostri partner chiave.', fr: 'l’un de nos partenaires clés.' },
    'Избранные образцы тканей доступны для просмотра': { it: 'Una selezione di campioni di tessuti è disponibile per la visione', fr: 'Des échantillons de tissus sélectionnés sont disponibles à la découverte' },
    'в Париже.': { it: 'a Parigi.', fr: 'à Paris.' },
    'Мы приглашаем вас увидеть материалы вживую, прикоснуться к фактуре и почувствовать характер будущего изделия. Для организации встречи достаточно связаться с дизайнером напрямую.': { it: 'Vi invitiamo a scoprire i materiali dal vivo, a percepirne la texture e a sentire il carattere del futuro capo. Per organizzare un incontro è sufficiente contattare direttamente la designer.', fr: 'Nous vous invitons à voir les matières en personne, à en ressentir la texture et à percevoir le caractère du futur vêtement. Pour organiser une rencontre, il suffit de contacter directement la créatrice.' },
    'Каждое изделие AnArA создаётся с вниманием к пропорциям, линиям и ткани.': { it: 'Ogni creazione AnArA è realizzata con un’attenzione particolare alle proporzioni, alle linee e al tessuto.', fr: 'Chaque création AnArA est réalisée avec une attention particulière portée aux proportions, aux lignes et au tissu.' },
    'Мы верим, что платье должно не только украшать, но и раскрывать характер клиента.': { it: 'Crediamo che un abito non debba solo valorizzare, ma anche esprimere il carattere di chi lo indossa.', fr: 'Nous croyons qu’une robe ne doit pas seulement sublimer, mais aussi révéler le caractère de la personne qui la porte.' },
    'КАК СОЗДАЁТСЯ ВАШ НАРЯД': { it: 'COME NASCE IL VOSTRO CAPO', fr: 'COMMENT NAÎT VOTRE TENUE' },
    'Созвон с дизайнером': { it: 'Incontro con la designer', fr: 'Entretien avec la créatrice' },
    'Мы встречаемся онлайн (Zoom или WhatsApp), чтобы обсудить модель, ткани и детали': { it: 'Ci incontriamo online (Zoom o WhatsApp) per discutere il modello, i tessuti e i dettagli', fr: 'Nous nous rencontrons en ligne (Zoom ou WhatsApp) afin de discuter du modèle, des tissus et des détails' },
    'Снятие мерок': { it: 'Presa delle misure', fr: 'Prise de mesures' },
    'Вы получаете подробные инструкции для самостоятельного снятия мерок': { it: 'Riceverete istruzioni dettagliate per rilevare le misure in autonomia', fr: 'Vous recevez des instructions détaillées pour prendre vos mesures en toute autonomie' },
    'Пошив на манекене': { it: 'Realizzazione del prototipo su manichino', fr: 'Confection sur mannequin' },
    'Мы создаём макет вашего изделия и отправляем фото для согласования': { it: 'Creiamo un prototipo del vostro capo e vi inviamo le immagini per l’approvazione', fr: 'Nous réalisons un prototype de votre pièce et vous envoyons des photos pour validation' },
    'Пошив в ателье в Милане': { it: 'Confezione in atelier a Milano', fr: 'Confection dans notre atelier à Milan' },
    'Изделие отшивается вручную мастерами с многолетним опытом': { it: 'Il capo viene realizzato a mano da maestri artigiani con anni di esperienza', fr: 'La pièce est confectionnée à la main par des artisans bénéficiant de nombreuses années d’expérience' },
    'Доставка': { it: 'Spedizione', fr: 'Livraison' },
    'Курьерская доставка по всему миру.': { it: 'Spedizione tramite corriere in tutto il mondo.', fr: 'Livraison par service de messagerie dans le monde entier.' },
    'Каждое изделие упаковано с особым вниманием': { it: 'Ogni capo viene confezionato con particolare cura.', fr: 'Chaque pièce est emballée avec un soin particulier.' },
    'Наши клиенты живут в Париже, Милане, Алматы и по всему миру.': { it: 'I nostri clienti si trovano tra Parigi, Milano, Almaty e molte altre città nel mondo.', fr: 'Nos clients vivent à Paris, Milan, Almaty et partout dans le monde.' },
    'Их объединяет одно — любовь к красоте, качеству и индивидуальности.': { it: 'Ciò che li accomuna è l’amore per la bellezza, la qualità e l’individualità.', fr: 'Ils sont unis par une même passion : l’amour de la beauté, de la qualité et de l’individualité.' },
    'ОТВЕТЫ НА ЧАСТО ЗАДАВАЕМЫЕ ВОПРОСЫ': { it: 'DOMANDE FREQUENTI', fr: 'QUESTIONS FRÉQUEMMENT POSÉES' },
    'Ответы на вопросы': { it: 'Domande frequenti', fr: 'Réponses aux questions' },
    'Как производится оплата?': { it: 'Come avviene il pagamento?', fr: 'Comment s’effectue le paiement ?' },
    'После согласования модели и выбора ткани вносится предоплата 50%. Остальная сумма — после утверждения готового изделия.': { it: 'Dopo l’approvazione del modello e la scelta del tessuto viene richiesto un acconto del 50%. Il saldo viene effettuato dopo l’approvazione del capo finito.', fr: 'Après validation du modèle et du choix du tissu, un acompte de 50 % est demandé. Le solde est réglé après l’approbation de la pièce finale.' },
    'Какие сроки пошива?': { it: 'Quali sono i tempi di realizzazione?', fr: 'Quels sont les délais de confection ?' },
    'В зависимости от сложности модели — от 2 до 6 недель.': { it: 'A seconda della complessità del modello — da 2 a 6 settimane.', fr: 'Selon la complexité du modèle — de 2 à 6 semaines.' },
    'Как осуществляется доставка?': { it: 'Come avviene la spedizione?', fr: 'Comment s’effectue la livraison ?' },
    'Мы отправляем заказы курьерскими службами по всему миру. Стоимость и сроки уточняются при оформлении заказа.': { it: 'Spediamo gli ordini tramite corrieri internazionali in tutto il mondo. Costi e tempi di consegna vengono concordati al momento dell’ordine.', fr: 'Nous expédions les commandes par services de messagerie dans le monde entier. Les coûts et les délais sont précisés lors de la validation de la commande.' },
    'СТАТЬИ И ИНТЕРВЬЮ': { it: 'ARTICOLI E INTERVISTE', fr: 'ARTICLES ET INTERVIEWS' },
    'Впервые для участия в BFW в Улан-Удэ приехала Анара Баянова, модельер, директор «Italian-Kazakhstan Fashion Academy»': { it: 'Per la prima volta ha partecipato alla BFW di Ulan-Ude Anara Bayanova, stilista e direttrice della «Italian-Kazakhstan Fashion Academy».', fr: 'Pour la première fois, Anara Bayanova est venue à Oulan-Oudé pour participer à la BFW, en tant que créatrice de mode et directrice de l’« Italian-Kazakhstan Fashion Academy »' },
    'Baikal Fashion Week 2018 — пресс-конференция': { it: 'Baikal Fashion Week 2018 — conferenza stampa', fr: 'Baikal Fashion Week 2018 — conférence de presse' },
    'Фрагмент пресс-конференции': { it: 'Un estratto dalla conferenza stampa', fr: 'Extrait de la conférence de presse' },
    'Интервью к фильму «Распутин»': { it: 'Intervista in occasione del film “Rasputin”', fr: 'Interview autour du film « Raspoutine »' },
    'Трейлер к фильму «Алматинские хроники»': { it: 'Trailer del film “Cronache di Almaty”', fr: 'Bande-annonce du film « Chroniques d’Almaty »' },
    'Анара Баянова совместно с Arsene Duevi исполнила песню к трейлеру фильма своего отца Арсена Баянова': { it: 'Anara Bayanova, insieme ad Arsene Duevi, ha interpretato una canzone per il trailer del film di suo padre, Arsene Bayanova.', fr: 'Anara Bayanova, en collaboration avec Arsene Duevi, interprète une chanson pour la bande-annonce du film de son père, Arsene Bayanova' },
    'Выступление на конференции в Милане, посвящённой проблеме Аральского моря': { it: 'Intervento a una conferenza a Milano dedicata alla problematica del Mar d’Aral', fr: 'Intervention lors d’une conférence à Milan consacrée à la problématique de la mer d’Aral' },
    'Анара Баянова: топ-модель по-казахски': { it: 'Anara Bayanova: una top model in stile kazako', fr: 'Anara Bayanova : top model à la kazakhe' },
    'Интервью': { it: 'Intervista', fr: 'Interview' },
    'Для индивидуального заказа или сотрудничества напишите мне напрямую:': { it: 'Per ordini su misura o collaborazioni, contattatemi direttamente:', fr: 'Pour une commande sur mesure ou une collaboration, écrivez-moi directement :' },
    '© Все права защищены': { it: '© Tutti i diritti riservati', fr: '© Tous droits réservés' },
    'Политика конфиденциальности': { it: 'Informativa sulla privacy', fr: 'Politique de confidentialité' },

    'Основное меню': { it: 'Menu principale', fr: 'Menu principal' },
    'Открыть меню': { it: 'Apri menu', fr: 'Ouvrir le menu' },
    'Меню': { it: 'Menu', fr: 'Menu' },
    'Закрыть меню': { it: 'Chiudi menu', fr: 'Fermer le menu' },
    'Язык сайта': { it: 'Lingua del sito', fr: 'Langue du site' },
    'Социальные сети': { it: 'Social network', fr: 'Réseaux sociaux' },
    'Навигация по сайту': { it: 'Navigazione del sito', fr: 'Navigation du site' },
    'Наверх — Anara Bayanova': { it: 'Torna su — Anara Bayanova', fr: 'Retour en haut — Anara Bayanova' },
    'Галерея коллекции Summer Dream — круговая карусель': { it: 'Galleria della collezione Summer Dream — carosello circolare', fr: 'Galerie de la collection Summer Dream — carrousel circulaire' },
    'Галерея тканей — часть 1': { it: 'Galleria di tessuti — parte 1', fr: 'Galerie de tissus — partie 1' },
    'Галерея тканей — часть 2': { it: 'Galleria di tessuti — parte 2', fr: 'Galerie de tissus — partie 2' },
    'Галерея клиентов': { it: 'Galleria dei clienti', fr: 'Galerie des clients' },
    'Предыдущие фото': { it: 'Foto precedenti', fr: 'Photos précédentes' },
    'Следующие фото': { it: 'Foto successive', fr: 'Photos suivantes' },
    'Просмотр фото': { it: 'Visualizza foto', fr: 'Voir la photo' },
    'Закрыть': { it: 'Chiudi', fr: 'Fermer' },
    'Предыдущее фото': { it: 'Foto precedente', fr: 'Photo précédente' },
    'Следующее фото': { it: 'Foto successiva', fr: 'Photo suivante' },

    'AnArA Couture Atelier — модель в серебристом платье на каменной лестнице': { it: 'AnArA Couture Atelier — modella in abito argentato su una scalinata di pietra', fr: 'AnArA Couture Atelier — mannequin en robe argentée sur un escalier en pierre' },
    'AnArA Couture Atelier — модель в чёрном платье с золотой лентой у золочёных ворот': { it: 'AnArA Couture Atelier — modella in abito nero con nastro dorato davanti a un cancello dorato', fr: 'AnArA Couture Atelier — mannequin en robe noire avec un ruban doré devant une grille dorée' },
    'AnArA Couture Atelier — модель поднимается по широкой лестнице к золочёным дверям': { it: 'AnArA Couture Atelier — modella sale un’ampia scalinata verso porte dorate', fr: 'AnArA Couture Atelier — mannequin gravit un large escalier vers des portes dorées' },
    'AnArA Couture Atelier — модель в серебристом платье на каменных ступенях': { it: 'AnArA Couture Atelier — modella in abito argentato sui gradini di pietra', fr: 'AnArA Couture Atelier — mannequin en robe argentée sur des marches en pierre' },
    'AnArA — логотип ателье': { it: 'AnArA — logo dell’atelier', fr: 'AnArA — logo de l’atelier' },
    'AnArA Couture Atelier — резной каменный барельеф': { it: 'AnArA Couture Atelier — bassorilievo in pietra intagliato', fr: 'AnArA Couture Atelier — bas-relief en pierre sculptée' },
    'AnArA Couture Atelier — модель в чёрном платье на лестнице': { it: 'AnArA Couture Atelier — modella in abito nero sulla scalinata', fr: 'AnArA Couture Atelier — mannequin en robe noire dans l’escalier' },
    'AnArA Couture Atelier — модель в чёрном платье с золотой лентой на фоне парижских окон': { it: 'AnArA Couture Atelier — modella in abito nero con nastro dorato sullo sfondo di finestre parigine', fr: 'AnArA Couture Atelier — mannequin en robe noire avec un ruban doré devant des fenêtres parisiennes' },
    'AnArA Couture Atelier — модель в чёрном платье с золотой лентой у дворца': { it: 'AnArA Couture Atelier — modella in abito nero con nastro dorato davanti a un palazzo', fr: 'AnArA Couture Atelier — mannequin en robe noire avec un ruban doré devant un palais' },
    'Анара Кастеева (Баянова) — дизайнер одежды': { it: 'Anara Kasteeva (Bayanova) — designer di moda', fr: 'Anara Kasteeva (Bayanova) — créatrice de mode' },
    'Возможность удаленного пошива без посещения ателье — AnArA Couture Atelier': { it: 'Possibilità di confezione a distanza senza recarsi in atelier — AnArA Couture Atelier', fr: 'Possibilité de confection sur mesure à distance, sans déplacement à l’atelier — AnArA Couture Atelier' },
    'Премиальные ткани и фурнитура из Италии, Франции, Испании и Японии — AnArA Couture Atelier': { it: 'Tessuti e finiture pregiati provenienti da Italia, Francia, Spagna e Giappone — AnArA Couture Atelier', fr: 'Tissus et finitions haut de gamme provenant d’Italie, de France, d’Espagne et du Japon — AnArA Couture Atelier' },
    'Работа с мастерами в Милане и Париже — AnArA Couture Atelier': { it: 'Collaborazione con maestri artigiani a Milano e Parigi — AnArA Couture Atelier', fr: 'Collaboration avec des artisans d’exception à Milan et à Paris — AnArA Couture Atelier' },
    'Полное сопровождение на каждом этапе — от идеи до готового изделия — AnArA Couture Atelier': { it: 'Assistenza completa in ogni fase — dall’idea al capo finito — AnArA Couture Atelier', fr: 'Accompagnement complet à chaque étape — de l’idée au vêtement final — AnArA Couture Atelier' },
    'Женская одежда — AnArA Couture Atelier': { it: 'Abbigliamento femminile — AnArA Couture Atelier', fr: 'Vêtements femme — AnArA Couture Atelier' },
    'Мужская одежда — AnArA Couture Atelier': { it: 'Abbigliamento maschile — AnArA Couture Atelier', fr: 'Vêtements homme — AnArA Couture Atelier' },
    'Аксессуары для дома — AnArA Couture Atelier': { it: 'Accessori per la casa — AnArA Couture Atelier', fr: 'Accessoires pour la maison — AnArA Couture Atelier' },
    'Анара Баянова на Baikal Fashion Week 2018': { it: 'Anara Bayanova alla Baikal Fashion Week 2018', fr: 'Anara Bayanova à la Baikal Fashion Week 2018' },
    'Пресс-конференция Baikal Fashion Week 2018': { it: 'Conferenza stampa Baikal Fashion Week 2018', fr: 'Conférence de presse Baikal Fashion Week 2018' },
    'Анара Баянова — интервью к фильму «Распутин»': { it: 'Anara Bayanova — intervista per il film “Rasputin”', fr: 'Anara Bayanova — interview autour du film « Raspoutine »' },
    'Трейлер к фильму «Алматинские хроники»': { it: 'Trailer del film “Cronache di Almaty”', fr: 'Bande-annonce du film « Chroniques d’Almaty »' },
    'Анара Баянова на конференции в Милане об Аральском море': { it: 'Anara Bayanova a una conferenza a Milano sul Mar d’Aral', fr: 'Anara Bayanova lors d’une conférence à Milan sur la mer d’Aral' },
    'Анара Баянова — топ-модель, интервью Pandaland': { it: 'Anara Bayanova — top model, intervista Pandaland', fr: 'Anara Bayanova — top model, interview Pandaland' }
  };

  function normalize(value) {
    return String(value).replace(/\s+/g, ' ').trim();
  }

  function lookup(raw, lang) {
    if (lang === 'ru') return raw;
    var key = normalize(raw);
    if (T[key] && T[key][lang]) return T[key][lang];
    var m = key.match(/^AnArA Couture Atelier — модель (\d+)$/);
    if (m) return 'AnArA Couture Atelier — ' + (lang === 'it' ? 'modello ' : 'modèle ') + m[1];
    m = key.match(/^AnArA Couture Atelier — модель (\d+) — AnArA$/);
    if (m) return null;
    m = key.match(/^AnArA Couture Atelier — образ коллекции Summer Dream, Look (\d+)$/);
    if (m) return lang === 'it' ? 'AnArA Couture Atelier — look della collezione Summer Dream, Look ' + m[1] : 'AnArA Couture Atelier — tenue de la collection Summer Dream, Look ' + m[1];
    return null;
  }

  function detectLang() {
    try {
      var m = location.search.match(/[?&]lang=(ru|it|fr)(?:&|$)/i);
      if (m) {
        var queryLang = m[1].toLowerCase();
        saveLang(queryLang);
        return queryLang;
      }
    } catch (e) {}
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved && LANGS.indexOf(saved) !== -1) return saved;
    } catch (e) {}
    return 'ru';
  }

  function saveLang(lang) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch (e) {}
  }

  function translateTextNodes(lang) {
    if (!document.body) return;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode: function (node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        var parent = node.parentElement;
        if (!parent || parent.closest('script,style,noscript,.lang-switch')) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    var node;
    while ((node = walker.nextNode())) {
      var raw = textStore.has(node) ? textStore.get(node) : node.nodeValue;
      if (!textStore.has(node)) textStore.set(node, raw);
      var m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
      var lead = m[1], body = m[2], trail = m[3];
      var value = lookup(body, lang);
      if (value === null || value === undefined) {
        node.nodeValue = raw;
        if (lang !== 'ru' && /[А-Яа-яЁё]/.test(body)) missing[lang + ':text:' + normalize(body)] = true;
      } else {
        node.nodeValue = lead + value + trail;
      }
    }
  }

  function translateAttrs(lang) {
    if (!document.body) return;
    var names = ['alt', 'aria-label', 'placeholder', 'title'];
    var els = document.body.querySelectorAll('*');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.closest('.lang-switch')) continue;
      var store = attrStore.get(el);
      if (!store) { store = {}; attrStore.set(el, store); }
      for (var j = 0; j < names.length; j++) {
        var name = names[j];
        if (!el.hasAttribute(name)) continue;
        var raw = Object.prototype.hasOwnProperty.call(store, name) ? store[name] : el.getAttribute(name);
        if (!Object.prototype.hasOwnProperty.call(store, name)) store[name] = raw;
        var value = lookup(raw, lang);
        if (value === null || value === undefined) {
          el.setAttribute(name, raw);
          if (lang !== 'ru' && /[А-Яа-яЁё]/.test(raw)) missing[lang + ':attr:' + normalize(raw)] = true;
        } else {
          el.setAttribute(name, value);
        }
      }
    }
  }

  function applyMeta(lang) {
    var data = META[lang] || META.ru;
    document.title = data.title;
    document.documentElement.setAttribute('lang', lang);
    function meta(sel, attr, val) {
      var el = document.head.querySelector(sel);
      if (el) el.setAttribute(attr, val);
    }
    meta('meta[name="description"]', 'content', data.desc);
    meta('meta[property="og:title"]', 'content', data.ogTitle);
    meta('meta[property="og:description"]', 'content', data.ogDesc);
    meta('meta[property="og:locale"]', 'content', data.locale);
    meta('meta[property="og:image:alt"]', 'content', data.ogAlt);
    var privacy = document.querySelector('.footer__copy a');
    if (privacy) privacy.setAttribute('href', data.privacy);
  }

  function setQuoteText(text) {
    if (!aq || !aq.it) return;
    var holder = aq.it.querySelector('[data-edit]');
    if (holder) holder.textContent = text;
    else aq.it.textContent = text;
  }

  function applyQuote(lang) {
    if (!aq) return;
    if (lang === 'fr') {
      setQuoteText(FR_QUOTE);
      aq.it.style.display = '';
      aq.ru.style.display = 'none';
      if (aq.sig2) aq.sig2.style.display = 'none';
    } else if (lang === 'it') {
      setQuoteText(aq.itOriginal);
      aq.it.style.display = '';
      aq.ru.style.display = 'none';
      if (aq.sig2) aq.sig2.style.display = 'none';
    } else {
      setQuoteText(aq.itOriginal);
      aq.it.style.display = '';
      aq.ru.style.display = '';
      if (aq.sig2) aq.sig2.style.display = '';
    }
  }

  function updateSwitchers(lang) {
    var buttons = document.querySelectorAll('.lang-switch button[data-lang]');
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].getAttribute('data-lang') === lang;
      buttons[i].setAttribute('aria-pressed', on ? 'true' : 'false');
    }
  }

  function apply(lang) {
    if (lang && LANGS.indexOf(lang) !== -1) current = lang;
    applyMeta(current);
    translateTextNodes(current);
    translateAttrs(current);
    applyQuote(current);
    updateSwitchers(current);
    window.__i18nMissing = missing;
  }

  function setLang(lang) {
    if (LANGS.indexOf(lang) === -1) return;
    current = lang;
    saveLang(lang);
    apply(current);
  }

  function init() {
    if (initialized) return;
    initialized = true;
    current = detectLang();
    var aqEl = document.querySelector('.about .aq');
    if (aqEl) {
      var sigs = aqEl.querySelectorAll('.aq__sig');
      aq = {
        it: aqEl.querySelector('.aq__it'),
        ru: aqEl.querySelector('.aq__ru'),
        sig2: sigs.length > 1 ? sigs[1] : null,
        itOriginal: aqEl.querySelector('.aq__it') ? aqEl.querySelector('.aq__it').textContent : ''
      };
    }
    var buttons = document.querySelectorAll('.lang-switch button[data-lang]');
    for (var i = 0; i < buttons.length; i++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          setLang(btn.getAttribute('data-lang'));
        });
      })(buttons[i]);
    }
    apply(current);
  }

  window.AnaraI18n = {
    init: init,
    apply: apply,
    setLang: setLang,
    getLang: function () { return current; },
    t: function (text) { var v = lookup(text, current); return v === null || v === undefined ? text : v; },
    getMissing: function () { return missing; }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
