/* ================================================================
   MEMORIZA — the texts to learn by heart (js/memoriza-data.js)

   Every text here is in the public domain:
   - Poems: authors who wrote before 1929, each with author and the year it
     was first published, checked word for word against first editions
     and scans (Stevenson 1885, Rossetti 1872, Tennyson 1851, Longfellow
     1845, Kilmer 1913, Jane Taylor 1806; Martí 1891 — «en julio», «oruga»
     as in the first edition; Darío 1888 and 1908, Machado 1912; Santa
     Teresa, 16th century, undated; "Los pollitos" from its first printing,
     Ismael Parraguez, Poesías infantiles, 1907, with «y» for the old «i»).
     Rossetti has the modern spelling "through" for "thro'".
   - Prayers: the traditional wording. The Spanish ones are word for
     word the texts in Fe Explorador (js/fe-explorador.js); a unit test
     keeps them the same.
   - Bible verses, only from public-domain translations:
       English: Douay-Rheims, Challoner revision (1752). Its Psalms are
                numbered as in the Vulgate, so Psalm 22 here is
                Psalm 23 in most other Bibles (both are shown).
       Español: Reina-Valera 1909. Ortografía actualizada: «a», «o» y
                «e» sueltas van sin tilde, y las mayúsculas van como hoy
                (no al empezar cada verso); las palabras son las de 1909.
   - Times tables and country capitals are built from numbers and from
     the World Atlas data (js/world-atlas-data.js).

   Text format: one line per line of the text, a blank line between
   stanzas. Texts are plain text; they only ever reach the page as text.

   tier: the youngest age band it suits (0: 4–5, 1: 6–8, 2: 9–11,
   3: 12+). Older kids see everything; younger ones see "Para ti" on
   the ones that fit them.
   ================================================================ */

var MemorizaData = (function () {
  'use strict';

  var PACKS = [
    { id: 'prayers',  t: ['Oraciones', 'Prayers'],             d: ['Las oraciones de cada día.', 'The prayers of every day.'] },
    { id: 'poems',    t: ['Poemas', 'Poems'],                  d: ['Poemas clásicos para decir de memoria.', 'Classic poems to say by heart.'] },
    { id: 'bible',    t: ['Versículos', 'Bible verses'],       d: ['Versículos de la Biblia (Reina-Valera 1909 · Douay-Rheims).', 'Bible verses (Douay-Rheims · Reina-Valera 1909).'] },
    { id: 'tables',   t: ['Tablas de multiplicar', 'Times tables'], d: ['Del 2 al 12, hasta que salgan solas.', 'From 2 to 12, until they come by themselves.'] },
    { id: 'capitals', t: ['Capitales', 'Capitals'],            d: ['Las capitales del mundo, región por región.', 'The world\'s capitals, region by region.'] },
    { id: 'custom',   t: ['De mis papás', 'From my parents'],  d: ['Lo que tus papás agregaron para ti: un poema del colegio, un discurso…', 'What your parents added for you: a poem for school, a speech…'] }
  ];

  var SOURCES = {
    dr: ['Douay-Rheims (revisión de Challoner, 1752), dominio público', 'Douay-Rheims (Challoner revision, 1752), public domain'],
    rv: ['Reina-Valera 1909, dominio público (ortografía actualizada)', 'Reina-Valera 1909, public domain (spelling updated)']
  };

  // ── prayers ─────────────────────────────────────────────────
  // pair: the same prayer in the other language.
  var PRAYERS = [
    { id: 'pr-cruz-es', pair: 'cruz', lang: 'es', tier: 0, title: 'Señal de la Cruz',
      text: 'Por la señal de la Santa Cruz,\nde nuestros enemigos\nlíbranos, Señor, Dios nuestro.\nEn el nombre del Padre,\ny del Hijo,\ny del Espíritu Santo. Amén.' },
    { id: 'pr-cruz-en', pair: 'cruz', lang: 'en', tier: 0, title: 'Sign of the Cross',
      text: 'In the name of the Father,\nand of the Son,\nand of the Holy Spirit.\nAmen.' },

    { id: 'pr-padre-es', pair: 'padre', lang: 'es', tier: 0, title: 'Padre Nuestro',
      text: 'Padre nuestro, que estás en el cielo,\nsantificado sea tu Nombre;\nvenga a nosotros tu reino;\nhágase tu voluntad\nen la tierra como en el cielo.\nDanos hoy nuestro pan de cada día;\nperdona nuestras ofensas,\ncomo también nosotros perdonamos\na los que nos ofenden;\nno nos dejes caer en la tentación,\ny líbranos del mal. Amén.' },
    { id: 'pr-padre-en', pair: 'padre', lang: 'en', tier: 0, title: 'Our Father',
      text: 'Our Father, who art in heaven,\nhallowed be thy name;\nthy kingdom come,\nthy will be done\non earth as it is in heaven.\nGive us this day our daily bread,\nand forgive us our trespasses,\nas we forgive those who trespass against us;\nand lead us not into temptation,\nbut deliver us from evil. Amen.' },

    { id: 'pr-ave-es', pair: 'ave', lang: 'es', tier: 0, title: 'Ave María',
      text: 'Dios te salve, María, llena eres de gracia,\nel Señor es contigo;\nbendita tú eres entre todas las mujeres,\ny bendito es el fruto de tu vientre, Jesús.\nSanta María, Madre de Dios,\nruega por nosotros, pecadores,\nahora y en la hora de nuestra muerte. Amén.' },
    { id: 'pr-ave-en', pair: 'ave', lang: 'en', tier: 0, title: 'Hail Mary',
      text: 'Hail Mary, full of grace,\nthe Lord is with thee;\nblessed art thou among women,\nand blessed is the fruit of thy womb, Jesus.\nHoly Mary, Mother of God,\npray for us sinners,\nnow and at the hour of our death. Amen.' },

    { id: 'pr-gloria-es', pair: 'gloria', lang: 'es', tier: 0, title: 'Gloria',
      text: 'Gloria al Padre,\ny al Hijo,\ny al Espíritu Santo.\nComo era en el principio,\nahora y siempre,\npor los siglos de los siglos. Amén.' },
    { id: 'pr-gloria-en', pair: 'gloria', lang: 'en', tier: 0, title: 'Glory Be',
      text: 'Glory be to the Father,\nand to the Son,\nand to the Holy Spirit.\nAs it was in the beginning,\nis now, and ever shall be,\nworld without end. Amen.' },

    { id: 'pr-angel-es', pair: 'angel', lang: 'es', tier: 0, title: 'Ángel de la Guarda',
      text: 'Ángel de la guarda,\ndulce compañía,\nno me desampares\nni de noche ni de día.\nNo me dejes solo,\nque me perdería.\nAmén.' },
    { id: 'pr-angel-en', pair: 'angel', lang: 'en', tier: 0, title: 'Angel of God',
      text: 'Angel of God,\nmy guardian dear,\nto whom God\'s love\ncommits me here,\never this day\nbe at my side,\nto light and guard,\nto rule and guide.\nAmen.' },

    { id: 'pr-mesa-es', pair: 'mesa', lang: 'es', tier: 0, title: 'Bendición de la Mesa',
      text: 'Bendícenos, Señor,\ny bendice estos alimentos\nque por tu bondad vamos a recibir.\nPor Jesucristo, nuestro Señor. Amén.' },
    { id: 'pr-mesa-en', pair: 'mesa', lang: 'en', tier: 0, title: 'Grace Before Meals',
      text: 'Bless us, O Lord,\nand these thy gifts,\nwhich we are about to receive\nfrom thy bounty,\nthrough Christ our Lord.\nAmen.' },

    { id: 'pr-salve-es', pair: 'salve', lang: 'es', tier: 2, title: 'Salve',
      text: 'Dios te salve, Reina y Madre de misericordia,\nvida, dulzura y esperanza nuestra;\nDios te salve.\nA ti llamamos los desterrados hijos de Eva;\na ti suspiramos, gimiendo y llorando,\nen este valle de lágrimas.\nEa, pues, Señora, abogada nuestra,\nvuelve a nosotros esos tus ojos misericordiosos;\ny después de este destierro,\nmuéstranos a Jesús, fruto bendito de tu vientre.\n¡Oh clementísima, oh piadosa, oh dulce Virgen María!\nAmén.' },
    { id: 'pr-salve-en', pair: 'salve', lang: 'en', tier: 2, title: 'Hail, Holy Queen',
      text: 'Hail, holy Queen, Mother of mercy,\nour life, our sweetness and our hope.\nTo thee do we cry,\npoor banished children of Eve;\nto thee do we send up our sighs,\nmourning and weeping in this valley of tears.\nTurn then, most gracious advocate,\nthine eyes of mercy toward us;\nand after this our exile,\nshow unto us the blessed fruit of thy womb, Jesus.\nO clement, O loving, O sweet Virgin Mary.\nAmen.' },

    { id: 'pr-credo-es', lang: 'es', tier: 2, title: 'Credo (Símbolo de los Apóstoles)',
      text: 'Creo en Dios, Padre todopoderoso,\nCreador del cielo y de la tierra.\nCreo en Jesucristo, su único Hijo, nuestro Señor,\nque fue concebido por obra y gracia del Espíritu Santo,\nnació de Santa María Virgen,\npadeció bajo el poder de Poncio Pilato,\nfue crucificado, muerto y sepultado,\ndescendió a los infiernos,\nal tercer día resucitó de entre los muertos,\nsubió a los cielos\ny está sentado a la derecha de Dios, Padre todopoderoso.\nDesde allí ha de venir a juzgar a vivos y muertos.\nCreo en el Espíritu Santo,\nla santa Iglesia católica,\nla comunión de los santos,\nel perdón de los pecados,\nla resurrección de la carne\ny la vida eterna. Amén.' }
  ];

  // ── poems ───────────────────────────────────────────────────
  var POEMS = [
    // English
    { id: 'po-star', lang: 'en', tier: 0, title: 'The Star', by: 'Jane Taylor', year: 1806,
      text: 'Twinkle, twinkle, little star,\nHow I wonder what you are!\nUp above the world so high,\nLike a diamond in the sky.\n\nWhen the blazing sun is gone,\nWhen he nothing shines upon,\nThen you show your little light,\nTwinkle, twinkle, all the night.' },
    { id: 'po-rain', lang: 'en', tier: 0, title: 'Rain', by: 'Robert Louis Stevenson', year: 1885,
      text: 'The rain is raining all around,\nIt falls on field and tree,\nIt rains on the umbrellas here,\nAnd on the ships at sea.' },
    { id: 'po-happy', lang: 'en', tier: 0, title: 'Happy Thought', by: 'Robert Louis Stevenson', year: 1885,
      text: 'The world is so full of a number of things,\nI\'m sure we should all be as happy as kings.' },
    { id: 'po-wind', lang: 'en', tier: 1, title: 'Who Has Seen the Wind?', by: 'Christina Rossetti', year: 1872,
      text: 'Who has seen the wind?\nNeither I nor you:\nBut when the leaves hang trembling,\nThe wind is passing through.\n\nWho has seen the wind?\nNeither you nor I:\nBut when the trees bow down their heads,\nThe wind is passing by.' },
    { id: 'po-swing', lang: 'en', tier: 1, title: 'The Swing', by: 'Robert Louis Stevenson', year: 1885,
      text: 'How do you like to go up in a swing,\nUp in the air so blue?\nOh, I do think it the pleasantest thing\nEver a child can do!\n\nUp in the air and over the wall,\nTill I can see so wide,\nRivers and trees and cattle and all\nOver the countryside—\n\nTill I look down on the garden green,\nDown on the roof so brown—\nUp in the air I go flying again,\nUp in the air and down!' },
    { id: 'po-bed', lang: 'en', tier: 1, title: 'Bed in Summer', by: 'Robert Louis Stevenson', year: 1885,
      text: 'In winter I get up at night\nAnd dress by yellow candle-light.\nIn summer, quite the other way,\nI have to go to bed by day.\n\nI have to go to bed and see\nThe birds still hopping on the tree,\nOr hear the grown-up people\'s feet\nStill going past me in the street.\n\nAnd does it not seem hard to you,\nWhen all the sky is clear and blue,\nAnd I should like so much to play,\nTo have to go to bed by day?' },
    { id: 'po-eagle', lang: 'en', tier: 2, title: 'The Eagle', by: 'Alfred, Lord Tennyson', year: 1851,
      text: 'He clasps the crag with crooked hands;\nClose to the sun in lonely lands,\nRing\'d with the azure world, he stands.\n\nThe wrinkled sea beneath him crawls;\nHe watches from his mountain walls,\nAnd like a thunderbolt he falls.' },
    { id: 'po-arrow', lang: 'en', tier: 2, title: 'The Arrow and the Song', by: 'Henry Wadsworth Longfellow', year: 1845,
      text: 'I shot an arrow into the air,\nIt fell to earth, I knew not where;\nFor, so swiftly it flew, the sight\nCould not follow it in its flight.\n\nI breathed a song into the air,\nIt fell to earth, I knew not where;\nFor who has sight so keen and strong,\nThat it can follow the flight of song?\n\nLong, long afterward, in an oak\nI found the arrow, still unbroke;\nAnd the song, from beginning to end,\nI found again in the heart of a friend.' },
    { id: 'po-shadow', lang: 'en', tier: 2, title: 'My Shadow', by: 'Robert Louis Stevenson', year: 1885,
      text: 'I have a little shadow that goes in and out with me,\nAnd what can be the use of him is more than I can see.\nHe is very, very like me from the heels up to the head;\nAnd I see him jump before me, when I jump into my bed.\n\nThe funniest thing about him is the way he likes to grow—\nNot at all like proper children, which is always very slow;\nFor he sometimes shoots up taller like an india-rubber ball,\nAnd he sometimes gets so little that there\'s none of him at all.\n\nHe hasn\'t got a notion of how children ought to play,\nAnd can only make a fool of me in every sort of way.\nHe stays so close beside me, he\'s a coward you can see;\nI\'d think shame to stick to nursie as that shadow sticks to me!\n\nOne morning, very early, before the sun was up,\nI rose and found the shining dew on every buttercup;\nBut my lazy little shadow, like an arrant sleepy-head,\nHad stayed at home behind me and was fast asleep in bed.' },
    { id: 'po-trees', lang: 'en', tier: 2, title: 'Trees', by: 'Joyce Kilmer', year: 1913,
      text: 'I think that I shall never see\nA poem lovely as a tree.\n\nA tree whose hungry mouth is prest\nAgainst the earth\'s sweet flowing breast;\n\nA tree that looks at God all day,\nAnd lifts her leafy arms to pray;\n\nA tree that may in Summer wear\nA nest of robins in her hair;\n\nUpon whose bosom snow has lain;\nWho intimately lives with rain.\n\nPoems are made by fools like me,\nBut only God can make a tree.' },

    // Español
    { id: 'po-pollitos', lang: 'es', tier: 0, title: 'Los pollitos', by: 'Ismael Parraguez (Chile)', year: 1907,
      text: 'Los pollitos dicen\npío, pío, pío,\ncuando tienen hambre,\ncuando sienten frío.\n\nLa gallina busca\nel maíz o el trigo,\nles da la comida\ny les presta abrigo.\n\nBajo sus dos alas,\nacurrucaditos,\nhasta el otro día\nduermen los pollitos.' },
    { id: 'po-monte', lang: 'es', tier: 0, title: 'Si ves un monte de espumas', by: 'José Martí', year: 1891,
      text: 'Si ves un monte de espumas,\nes mi verso lo que ves:\nmi verso es un monte, y es\nun abanico de plumas.' },
    { id: 'po-nada', lang: 'es', tier: 1, title: 'Nada te turbe', by: 'Santa Teresa de Jesús', era: ['s. XVI', '16th c.'],
      text: 'Nada te turbe,\nnada te espante,\ntodo se pasa,\nDios no se muda;\nla paciencia\ntodo lo alcanza;\nquien a Dios tiene\nnada le falta:\nsolo Dios basta.' },
    { id: 'po-rosa', lang: 'es', tier: 1, title: 'Cultivo una rosa blanca', by: 'José Martí', year: 1891,
      text: 'Cultivo una rosa blanca\nen julio como en enero,\npara el amigo sincero\nque me da su mano franca.\n\nY para el cruel que me arranca\nel corazón con que vivo,\ncardo ni oruga cultivo:\ncultivo la rosa blanca.' },
    { id: 'po-sincero', lang: 'es', tier: 1, title: 'Yo soy un hombre sincero', by: 'José Martí', year: 1891,
      text: 'Yo soy un hombre sincero\nde donde crece la palma,\ny antes de morirme quiero\nechar mis versos del alma.\n\nYo vengo de todas partes,\ny hacia todas partes voy:\narte soy entre las artes,\nen los montes, monte soy.' },
    { id: 'po-margarita', lang: 'es', tier: 1, title: 'A Margarita Debayle (comienzo)', by: 'Rubén Darío', year: 1908,
      text: 'Margarita, está linda la mar,\ny el viento\nlleva esencia sutil de azahar;\nyo siento\nen el alma una alondra cantar;\ntu acento.\nMargarita, te voy a contar\nun cuento.' },
    { id: 'po-caminante', lang: 'es', tier: 2, title: 'Caminante, no hay camino', by: 'Antonio Machado', year: 1912,
      text: 'Caminante, son tus huellas\nel camino, y nada más;\ncaminante, no hay camino:\nse hace camino al andar.\nAl andar se hace camino,\ny al volver la vista atrás\nse ve la senda que nunca\nse ha de volver a pisar.\nCaminante, no hay camino,\nsino estelas en la mar.' },
    { id: 'po-caupolican', lang: 'es', tier: 3, title: 'Caupolicán', by: 'Rubén Darío', year: 1888,
      text: 'Es algo formidable que vio la vieja raza:\nrobusto tronco de árbol al hombro de un campeón\nsalvaje y aguerrido, cuya fornida maza\nblandiera el brazo de Hércules, o el brazo de Sansón.\n\nPor casco sus cabellos, su pecho por coraza,\npudiera tal guerrero, de Arauco en la región,\nlancero de los bosques, Nemrod que todo caza,\ndesjarretar un toro, o estrangular un león.\n\nAnduvo, anduvo, anduvo. Le vio la luz del día,\nle vio la tarde pálida, le vio la noche fría,\ny siempre el tronco de árbol a cuestas del titán.\n\n«¡El Toqui, el Toqui!», clama la conmovida casta.\nAnduvo, anduvo, anduvo. La Aurora dijo: «Basta»,\ne irguióse la alta frente del gran Caupolicán.' }
  ];

  // ── Bible verses ────────────────────────────────────────────
  // ref: [Spanish book name and verse, English]; src: 'rv' | 'dr'.
  var VERSES = [
    { id: 'bi-gen1-es', pair: 'gen1', lang: 'es', tier: 0, src: 'rv', ref: 'Génesis 1:1',
      text: 'En el principio crió Dios\nlos cielos y la tierra.' },
    { id: 'bi-gen1-en', pair: 'gen1', lang: 'en', tier: 0, src: 'dr', ref: 'Genesis 1:1',
      text: 'In the beginning God created\nheaven, and earth.' },

    { id: 'bi-ps23-es', pair: 'ps23', lang: 'es', tier: 0, src: 'rv', ref: 'Salmo 23:1',
      text: 'Jehová es mi pastor;\nnada me faltará.' },
    { id: 'bi-ps23-en', pair: 'ps23', lang: 'en', tier: 0, src: 'dr', ref: 'Psalm 22:1 (23:1)',
      text: 'The Lord ruleth me:\nand I shall want nothing.' },

    { id: 'bi-1jn4-es', pair: '1jn4', lang: 'es', tier: 0, src: 'rv', ref: '1 Juan 4:8',
      text: 'El que no ama, no conoce a Dios;\nporque Dios es amor.' },
    { id: 'bi-1jn4-en', pair: '1jn4', lang: 'en', tier: 0, src: 'dr', ref: '1 John 4:8',
      text: 'He that loveth not, knoweth not God:\nfor God is charity.' },

    { id: 'bi-phil4-es', pair: 'phil4', lang: 'es', tier: 0, src: 'rv', ref: 'Filipenses 4:13',
      text: 'Todo lo puedo en Cristo\nque me fortalece.' },
    { id: 'bi-phil4-en', pair: 'phil4', lang: 'en', tier: 0, src: 'dr', ref: 'Philippians 4:13',
      text: 'I can do all these things\nin him who strengtheneth me.' },

    { id: 'bi-ps119-es', pair: 'ps119', lang: 'es', tier: 1, src: 'rv', ref: 'Salmo 119:105',
      text: 'Lámpara es a mis pies tu palabra,\ny lumbrera a mi camino.' },
    { id: 'bi-ps119-en', pair: 'ps119', lang: 'en', tier: 1, src: 'dr', ref: 'Psalm 118:105 (119:105)',
      text: 'Thy word is a lamp to my feet,\nand a light to my paths.' },

    { id: 'bi-jn14-es', pair: 'jn14', lang: 'es', tier: 1, src: 'rv', ref: 'Juan 14:6',
      text: 'Jesús le dice: Yo soy el camino,\ny la verdad, y la vida:\nnadie viene al Padre,\nsino por mí.' },
    { id: 'bi-jn14-en', pair: 'jn14', lang: 'en', tier: 1, src: 'dr', ref: 'John 14:6',
      text: 'Jesus saith to him: I am the way,\nand the truth, and the life.\nNo man cometh to the Father,\nbut by me.' },

    { id: 'bi-mt19-es', pair: 'mt19', lang: 'es', tier: 1, src: 'rv', ref: 'Mateo 19:14',
      text: 'Y Jesús dijo: Dejad a los niños,\ny no les impidáis de venir a mí;\nporque de los tales\nes el reino de los cielos.' },
    { id: 'bi-mt19-en', pair: 'mt19', lang: 'en', tier: 1, src: 'dr', ref: 'Matthew 19:14',
      text: 'But Jesus said to them:\nSuffer the little children,\nand forbid them not to come to me:\nfor the kingdom of heaven is for such.' },

    { id: 'bi-lk1-es', pair: 'lk1', lang: 'es', tier: 1, src: 'rv', ref: 'Lucas 1:38',
      text: 'Entonces María dijo:\nHe aquí la sierva del Señor;\nhágase a mí conforme a tu palabra.\nY el ángel partió de ella.' },
    { id: 'bi-lk1-en', pair: 'lk1', lang: 'en', tier: 1, src: 'dr', ref: 'Luke 1:38',
      text: 'And Mary said:\nBehold the handmaid of the Lord;\nbe it done to me according to thy word.\nAnd the angel departed from her.' },

    { id: 'bi-ps46-es', pair: 'ps46', lang: 'es', tier: 2, src: 'rv', ref: 'Salmo 46:10',
      text: 'Estad quietos, y conoced que yo soy Dios:\nensalzado he de ser entre las gentes,\nensalzado seré en la tierra.' },
    { id: 'bi-ps46-en', pair: 'ps46', lang: 'en', tier: 2, src: 'dr', ref: 'Psalm 45:11 (46:10)',
      text: 'Be still and see that I am God;\nI will be exalted among the nations,\nand I will be exalted in the earth.' },

    { id: 'bi-prov3-es', pair: 'prov3', lang: 'es', tier: 2, src: 'rv', ref: 'Proverbios 3:5',
      text: 'Fíate de Jehová de todo tu corazón,\ny no estribes en tu prudencia.' },
    { id: 'bi-prov3-en', pair: 'prov3', lang: 'en', tier: 2, src: 'dr', ref: 'Proverbs 3:5',
      text: 'Have confidence in the Lord with all thy heart,\nand lean not upon thy own prudence.' },

    { id: 'bi-jn3-es', pair: 'jn3', lang: 'es', tier: 2, src: 'rv', ref: 'Juan 3:16',
      text: 'Porque de tal manera amó Dios al mundo,\nque ha dado a su Hijo unigénito,\npara que todo aquel que en él cree,\nno se pierda, mas tenga vida eterna.' },
    { id: 'bi-jn3-en', pair: 'jn3', lang: 'en', tier: 2, src: 'dr', ref: 'John 3:16',
      text: 'For God so loved the world,\nas to give his only begotten Son;\nthat whosoever believeth in him, may not perish,\nbut may have life everlasting.' },

    { id: 'bi-jn13-es', pair: 'jn13', lang: 'es', tier: 2, src: 'rv', ref: 'Juan 13:34',
      text: 'Un mandamiento nuevo os doy:\nQue os améis unos a otros:\ncomo os he amado,\nque también os améis los unos a los otros.' },
    { id: 'bi-jn13-en', pair: 'jn13', lang: 'en', tier: 2, src: 'dr', ref: 'John 13:34',
      text: 'A new commandment I give unto you:\nThat you love one another,\nas I have loved you,\nthat you also love one another.' },

    { id: 'bi-jos1-es', pair: 'jos1', lang: 'es', tier: 3, src: 'rv', ref: 'Josué 1:9',
      text: 'Mira que te mando que te esfuerces y seas valiente:\nno temas ni desmayes,\nporque Jehová tu Dios será contigo\nen donde quiera que fueres.' },
    { id: 'bi-jos1-en', pair: 'jos1', lang: 'en', tier: 3, src: 'dr', ref: 'Joshua 1:9',
      text: 'Behold I command thee, take courage, and be strong.\nFear not and be not dismayed:\nbecause the Lord thy God is with thee\nin all things whatsoever thou shalt go to.' },

    { id: 'bi-1cor13-es', pair: '1cor13', lang: 'es', tier: 3, src: 'rv', ref: '1 Corintios 13:4-7',
      text: 'La caridad es sufrida, es benigna;\nla caridad no tiene envidia,\nla caridad no hace sinrazón, no se ensancha;\nno es injuriosa, no busca lo suyo,\nno se irrita, no piensa el mal;\nno se huelga de la injusticia,\nmas se huelga de la verdad;\ntodo lo sufre, todo lo cree,\ntodo lo espera, todo lo soporta.' },
    { id: 'bi-1cor13-en', pair: '1cor13', lang: 'en', tier: 3, src: 'dr', ref: '1 Corinthians 13:4-7',
      text: 'Charity is patient, is kind:\ncharity envieth not, dealeth not perversely;\nis not puffed up;\nis not ambitious, seeketh not her own,\nis not provoked to anger, thinketh no evil;\nrejoiceth not in iniquity,\nbut rejoiceth with the truth;\nbeareth all things, believeth all things,\nhopeth all things, endureth all things.' }
  ];

  // ── times tables ────────────────────────────────────────────
  // One item per table, 2 to 12, each ×1 to ×10. The answer of each
  // line is what gets hidden. Tier: 2, 5 and 10 first.
  var TABLE_TIER = { 2: 1, 5: 1, 10: 1, 3: 1, 4: 1, 6: 2, 7: 2, 8: 2, 9: 2, 11: 2, 12: 3 };
  var TABLES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

  // ── capitals ────────────────────────────────────────────────
  // Groups of the World Atlas subregions; each group is split into
  // items of at most 8 countries (alphabetical by English name).
  var CAPITAL_GROUPS = [
    { id: 'sa', t: ['Sudamérica', 'South America'], sub: ['South America'], tier: 1 },
    { id: 'na', t: ['Norteamérica y Centroamérica', 'North and Central America'], sub: ['North America', 'Central America'], tier: 1 },
    { id: 'cb', t: ['El Caribe', 'The Caribbean'], sub: ['Caribbean'], tier: 2 },
    { id: 'we', t: ['Europa occidental y del sur', 'Western and Southern Europe'], sub: ['Western Europe', 'Southern Europe'], tier: 2 },
    { id: 'ne', t: ['Europa del norte y central', 'Northern and Central Europe'], sub: ['Northern Europe', 'Central Europe'], tier: 2 },
    { id: 'ee', t: ['Europa del este y del sureste', 'Eastern and Southeast Europe'], sub: ['Eastern Europe', 'Southeast Europe'], tier: 3 },
    { id: 'ea', t: ['Asia oriental y sudeste asiático', 'East and Southeast Asia'], sub: ['Eastern Asia', 'South-Eastern Asia'], tier: 2 },
    { id: 'sw', t: ['Asia del sur y central', 'South and Central Asia'], sub: ['Southern Asia', 'Central Asia'], tier: 3 },
    { id: 'me', t: ['Asia occidental', 'Western Asia'], sub: ['Western Asia'], tier: 3 },
    { id: 'af', t: ['África del norte y del sur', 'Northern and Southern Africa'], sub: ['Northern Africa', 'Southern Africa'], tier: 3 },
    { id: 'aw', t: ['África occidental', 'West Africa'], sub: ['Western Africa'], tier: 3 },
    { id: 'ac', t: ['África central y oriental', 'Central and East Africa'], sub: ['Middle Africa', 'Eastern Africa'], tier: 3 },
    { id: 'oc', t: ['Oceanía', 'Oceania'], sub: ['Australia and New Zealand', 'Melanesia', 'Micronesia', 'Polynesia'], tier: 2 }
  ];

  return {
    PACKS: PACKS, SOURCES: SOURCES, PRAYERS: PRAYERS, POEMS: POEMS, VERSES: VERSES,
    TABLES: TABLES, TABLE_TIER: TABLE_TIER, CAPITAL_GROUPS: CAPITAL_GROUPS
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = MemorizaData;
