/* ================================================================
   SKY EXPLORER — places, constellations, the checklist, Chile's
   observatories and the quizzes (js/sky-data.js)

   Every text is a pair [Spanish, English]. Facts are plain and
   checkable; the old stories are told as "In Greek stories…",
   without judging them. Constellation figures name their stars by
   Bayer letter ('Alp Ori' = Alpha Orionis), the way the Yale Bright
   Star Catalogue does; js/sky-stars.js turns those names into the
   catalogue's positions. Pure data: the global SkyData in the page,
   module.exports in the unit tests.
   ================================================================ */
var SkyData = (function() {
  'use strict';

  // Home is the family's town; "Chile tonight" is Santiago.
  var PLACES = {
    home:  { id: 'home',  lat: 37.35,  lon: -121.95, tz: 'America/Los_Angeles', name: ['Santa Clara, California', 'Santa Clara, California'], short: ['Casa', 'Home'] },
    chile: { id: 'chile', lat: -33.45, lon: -70.66,  tz: 'America/Santiago',    name: ['Santiago de Chile', 'Santiago, Chile'], short: ['Chile', 'Chile'] }
  };

  // Proper names shown on the chart (the brightest and best known).
  var STAR_NAMES = {
    'Alp CMa': ['Sirio', 'Sirius'], 'Alp Car': ['Canopo', 'Canopus'], 'Alp1 Cen': ['Alfa Centauri', 'Alpha Centauri'],
    'Alp Boo': ['Arturo', 'Arcturus'], 'Alp Lyr': ['Vega', 'Vega'], 'Alp Aur': ['Capella', 'Capella'], 'Bet Ori': ['Rigel', 'Rigel'],
    'Alp CMi': ['Proción', 'Procyon'], 'Alp Eri': ['Achernar', 'Achernar'], 'Alp Ori': ['Betelgeuse', 'Betelgeuse'],
    'Bet Cen': ['Beta Centauri', 'Beta Centauri'], 'Alp Aql': ['Altair', 'Altair'], 'Alp1 Cru': ['Ácrux', 'Acrux'],
    'Alp Tau': ['Aldebarán', 'Aldebaran'], 'Alp Sco': ['Antares', 'Antares'], 'Alp Vir': ['Espiga', 'Spica'],
    'Bet Gem': ['Pólux', 'Pollux'], 'Alp PsA': ['Fomalhaut', 'Fomalhaut'], 'Alp Cyg': ['Deneb', 'Deneb'],
    'Bet Cru': ['Mimosa', 'Mimosa'], 'Alp Leo': ['Régulo', 'Regulus'], 'Alp Gem': ['Cástor', 'Castor'],
    'Gam Cru': ['Gácrux', 'Gacrux'], 'Gam Ori': ['Bellatrix', 'Bellatrix'], 'Alp UMi': ['Polaris', 'Polaris'],
    'Alp UMa': ['Dubhe', 'Dubhe'], 'Alp Per': ['Mirfak', 'Mirfak'], 'Bet Per': ['Algol', 'Algol'],
    'Alp TrA': ['Atria', 'Atria'], 'Bet Car': ['Miaplacidus', 'Miaplacidus'], 'Bet Leo': ['Denébola', 'Denebola'],
    'Alp And': ['Alpheratz', 'Alpheratz'], 'Zet UMa': ['Mizar', 'Mizar'], 'Alp Dra': ['Thuban', 'Thuban'],
    'Eps Ori': ['Alnilam', 'Alnilam'], 'Zet Ori': ['Alnitak', 'Alnitak'], 'Del Ori': ['Mintaka', 'Mintaka'],
    'Gam2 Vel': ['Regor', 'Regor'], 'Eps Car': ['Avior', 'Avior'], 'Alp Ari': ['Hamal', 'Hamal']
  };

  // Deep-sky objects drawn as soft patches (J2000 positions, radius in degrees).
  var DEEP = [
    { id: 'lmc', ra: 80.89, dec: -69.76, r: 4.5, mag: 0.9, kind: 'galaxy', name: ['Nube Grande de Magallanes', 'Large Magellanic Cloud'] },
    { id: 'smc', ra: 13.19, dec: -72.83, r: 2.4, mag: 2.7, kind: 'galaxy', name: ['Nube Pequeña de Magallanes', 'Small Magellanic Cloud'] },
    { id: 'm45', ra: 56.75, dec: 24.12, r: 0.9, mag: 1.6, kind: 'cluster', name: ['Las Pléyades', 'The Pleiades'] },
    { id: 'm31', ra: 10.68, dec: 41.27, r: 1.2, mag: 3.4, kind: 'galaxy', name: ['Galaxia de Andrómeda', 'Andromeda Galaxy'] },
    { id: 'm42', ra: 83.82, dec: -5.39, r: 0.6, mag: 4.0, kind: 'nebula', name: ['Nebulosa de Orión', 'Orion Nebula'] },
    { id: 'omc', ra: 201.70, dec: -47.48, r: 0.5, mag: 3.9, kind: 'cluster', name: ['Omega Centauri', 'Omega Centauri'] }
  ];

  var PLANETS = {
    mercury: { name: ['Mercurio', 'Mercury'], color: '#c9b8a6', fact: ['El planeta más cercano al Sol. Da una vuelta al Sol en 88 días; se ve solo cerca del horizonte, poco después de la puesta o antes de la salida del Sol.', 'The planet closest to the Sun. It goes around the Sun in 88 days and is only seen low in the sky, just after sunset or before sunrise.'] },
    venus:   { name: ['Venus', 'Venus'], color: '#fff4cf', fact: ['Después de la Luna, lo más brillante del cielo nocturno. Sus nubes blancas reflejan mucha luz. Es el «lucero» de la tarde o de la mañana.', 'After the Moon, the brightest thing in the night sky. Its white clouds reflect a lot of sunlight. It is the "evening star" or the "morning star".'] },
    mars:    { name: ['Marte', 'Mars'], color: '#ff9a6b', fact: ['El planeta rojo: su suelo tiene mucho óxido de hierro. Tiene el volcán más alto conocido, el Monte Olimpo, de unos 22 km.', 'The red planet: its ground is full of iron oxide (rust). It has the tallest known volcano, Olympus Mons, about 22 km high.'] },
    jupiter: { name: ['Júpiter', 'Jupiter'], color: '#ffe2b5', fact: ['El planeta más grande. Con binoculares se ven sus cuatro lunas grandes, que Galileo descubrió en 1610.', 'The biggest planet. Binoculars show its four large moons, which Galileo discovered in 1610.'] },
    saturn:  { name: ['Saturno', 'Saturn'], color: '#f1d79a', fact: ['El planeta de los anillos, hechos de trozos de hielo y roca. Un telescopio pequeño ya los muestra.', 'The ringed planet; the rings are pieces of ice and rock. A small telescope already shows them.'] },
    uranus:  { name: ['Urano', 'Uranus'], color: '#a9e4e8', fact: ['Descubierto con telescopio por William Herschel en 1781. Gira «acostado», con su eje casi horizontal.', 'Discovered with a telescope by William Herschel in 1781. It spins "lying on its side".'] },
    neptune: { name: ['Neptuno', 'Neptune'], color: '#7aa7ff', fact: ['Encontrado en 1846 gracias a las matemáticas: su gravedad desviaba a Urano. Necesita telescopio.', 'Found in 1846 thanks to mathematics: its gravity was tugging on Uranus. It needs a telescope.'] }
  };

  // Eight phases, index 0 = new moon (see SkyAstro.moonPhase).
  var MOON_PHASES = [
    ['Luna nueva', 'New Moon'], ['Luna creciente', 'Waxing crescent'], ['Cuarto creciente', 'First quarter'], ['Gibosa creciente', 'Waxing gibbous'],
    ['Luna llena', 'Full Moon'], ['Gibosa menguante', 'Waning gibbous'], ['Cuarto menguante', 'Last quarter'], ['Luna menguante', 'Waning crescent']
  ];

  /* The constellations. lines: polylines of star names. find: how to
     find it; sci: a science note; story: the old story or the name's
     origin, told neutrally; kid: one short line for the youngest.
     south: true for the far-southern ones (not seen from California). */
  var CONSTELLATIONS = [
    { id: 'ori', latin: 'Orion', name: ['Orión', 'Orion'],
      lines: [['Kap Ori', 'Zet Ori', 'Eps Ori', 'Del Ori', 'Bet Ori'], ['Zet Ori', 'Alp Ori', 'Lam Ori', 'Gam Ori', 'Del Ori'], ['Alp Ori', 'Gam Ori']],
      kid: ['Busca tres estrellas en fila: ¡el cinturón del cazador!', 'Look for three stars in a row: the hunter\'s belt!'],
      find: ['Tres estrellas brillantes en una fila corta: el cinturón de Orión (en Chile, «las Tres Marías»). Arriba (en California) hay una estrella roja, Betelgeuse, y abajo una blanco-azulada, Rigel. Se ve en las noches de diciembre a marzo; desde Chile aparece «de cabeza».', 'Three bright stars in a short straight row: Orion\'s Belt (in Chile, "las Tres Marías"). Above it (in California) is a red star, Betelgeuse, and below a blue-white one, Rigel. It is up on evenings from December to March; from Chile it looks upside down.'],
      sci: ['Betelgeuse es una supergigante roja: si estuviera en el lugar del Sol, llegaría más allá de la órbita de Marte. Bajo el cinturón, la «espada» tiene la Nebulosa de Orión, una nube de gas donde están naciendo estrellas, a unos 1.300 años luz.', 'Betelgeuse is a red supergiant: put in the Sun\'s place, it would reach past the orbit of Mars. Below the belt, the "sword" holds the Orion Nebula, a cloud of gas where new stars are forming, about 1,300 light-years away.'],
      story: ['En los relatos griegos, Orión era un gran cazador. El Escorpión está al otro lado del cielo, así que nunca se ven los dos al mismo tiempo.', 'In Greek stories Orion was a great hunter. The Scorpion is on the other side of the sky, so the two are never up at the same time.'] },
    { id: 'uma', latin: 'Ursa Major', name: ['Osa Mayor', 'Great Bear (Big Dipper)'],
      lines: [['Del UMa', 'Alp UMa', 'Bet UMa', 'Gam UMa', 'Del UMa', 'Eps UMa', 'Zet UMa', 'Eta UMa']],
      kid: ['Siete estrellas con forma de cucharón.', 'Seven stars shaped like a big ladle.'],
      find: ['Siete estrellas con forma de cucharón o sartén, altas en el norte en las noches de primavera (en California). Desde el centro de Chile queda casi entera bajo el horizonte.', 'Seven stars shaped like a ladle or saucepan, high in the north on spring evenings (in California). From central Chile it stays almost entirely below the horizon.'],
      sci: ['Las dos estrellas del borde de la «olla», Dubhe y Merak, son los Punteros: sigue su línea unas cinco veces su distancia y llegas a Polaris. Mizar, en el mango, tiene una compañera más débil, Alcor.', 'The two stars at the end of the bowl, Dubhe and Merak, are the Pointers: follow their line about five times their distance and you reach Polaris. Mizar, in the handle, has a fainter companion, Alcor.'],
      story: ['Los griegos vieron una gran osa. En Inglaterra se llama «el Arado» y en Norteamérica «el Gran Cucharón».', 'The Greeks saw a great bear. In England it is "the Plough"; in North America, "the Big Dipper".'] },
    { id: 'umi', latin: 'Ursa Minor', name: ['Osa Menor', 'Little Bear (Little Dipper)'],
      lines: [['Alp UMi', 'Del UMi', 'Eps UMi', 'Zet UMi', 'Eta UMi', 'Gam UMi', 'Bet UMi', 'Zet UMi']],
      kid: ['Polaris casi no se mueve: siempre está en el norte.', 'Polaris hardly moves: it is always in the north.'],
      find: ['Sigue a los Punteros de la Osa Mayor hasta Polaris, la punta del mango de la Osa Menor. Sus otras estrellas son débiles: ayuda un cielo oscuro. Desde Chile no se ve.', 'Follow the Pointers of the Big Dipper to Polaris, the tip of the Little Dipper\'s handle. Its other stars are faint, so a dark sky helps. It cannot be seen from Chile.'],
      sci: ['Polaris está a menos de 1° del polo norte del cielo, por eso casi no se mueve mientras todo el cielo gira a su alrededor. Su altura sobre el horizonte es igual a tu latitud: unos 37° en Santa Clara. No es de las más brillantes: decenas de estrellas brillan más.', 'Polaris is less than 1° from the north pole of the sky, so it hardly moves while the whole sky turns around it. Its height above the horizon equals your latitude: about 37° in Santa Clara. It is not especially bright: dozens of stars are brighter.'],
      story: ['Los navegantes han usado Polaris para encontrar el norte por siglos. Como el eje de la Tierra se bambolea lentamente, en unos 12.000 años la estrella polar será Vega.', 'Sailors have used Polaris to find north for centuries. Because Earth\'s axis slowly wobbles, in about 12,000 years the pole star will be Vega.'] },
    { id: 'cas', latin: 'Cassiopeia', name: ['Casiopea', 'Cassiopeia'],
      lines: [['Eps Cas', 'Del Cas', 'Gam Cas', 'Alp Cas', 'Bet Cas']],
      kid: ['Cinco estrellas en forma de W.', 'Five stars shaped like a W.'],
      find: ['Una W (o M) de cinco estrellas, al otro lado de Polaris frente a la Osa Mayor. Mejor en las noches de otoño, en el norte. Desde Chile no se ve.', 'A W (or M) of five stars, on the other side of Polaris from the Big Dipper. Best on autumn evenings, in the north. It cannot be seen from Chile.'],
      sci: ['En 1572 el astrónomo danés Tycho Brahe vio aparecer una estrella nueva en Casiopea: era una supernova, la explosión de una estrella.', 'In 1572 the Danish astronomer Tycho Brahe saw a new star appear in Cassiopeia: it was a supernova, an exploding star.'],
      story: ['En los relatos griegos, Casiopea era una reina, madre de Andrómeda, sentada en su trono.', 'In Greek stories Cassiopeia was a queen, the mother of Andromeda, sitting on her throne.'] },
    { id: 'cyg', latin: 'Cygnus', name: ['Cisne', 'Swan'],
      lines: [['Alp Cyg', 'Gam Cyg', 'Eta Cyg', 'Bet1 Cyg'], ['Del Cyg', 'Gam Cyg', 'Eps Cyg']],
      kid: ['Una cruz grande que vuela por la Vía Láctea.', 'A big cross flying along the Milky Way.'],
      find: ['En noches de verano y otoño, alto: una cruz larga (la Cruz del Norte) sobre la Vía Láctea. Su estrella más brillante, Deneb, es una esquina del Triángulo de Verano.', 'On summer and autumn evenings, high up: a long cross (the Northern Cross) along the Milky Way. Its brightest star, Deneb, is one corner of the Summer Triangle.'],
      sci: ['Deneb es una de las estrellas más luminosas que vemos a simple vista: se ve brillante aunque está a unos 2.600 años luz (es difícil de medir). Con un telescopio pequeño, Albireo, el pico del cisne, son dos estrellas: una dorada y una azul.', 'Deneb is one of the most luminous stars we can see by eye: it looks bright although it is about 2,600 light-years away (hard to measure). In a small telescope Albireo, the swan\'s beak, is two stars: one gold and one blue.'],
      story: ['Los griegos vieron un cisne volando hacia el sur a lo largo de la Vía Láctea.', 'The Greeks saw a swan flying south along the Milky Way.'] },
    { id: 'lyr', latin: 'Lyra', name: ['Lira', 'Lyre'],
      lines: [['Alp Lyr', 'Zet1 Lyr', 'Bet Lyr', 'Gam Lyr', 'Del2 Lyr', 'Zet1 Lyr']],
      kid: ['Vega es una estrella blanca muy brillante del verano.', 'Vega is a very bright white star of summer.'],
      find: ['Vega, una estrella blanco-azulada muy brillante, alta en las noches de verano; a su lado, un pequeño paralelogramo de estrellas débiles.', 'Vega, a bright blue-white star, high on summer evenings; next to it, a small parallelogram of faint stars.'],
      sci: ['Vega fue la primera estrella, después del Sol, en ser fotografiada (1850). Gira tan rápido que se ensancha en su ecuador.', 'Vega was the first star after the Sun to be photographed (1850). It spins so fast that it bulges at its equator.'],
      story: ['Es la lira de Orfeo, el músico de los relatos griegos. En Asia oriental, Vega y Altair son la tejedora y el pastor de un cuento famoso, separados por el río de la Vía Láctea.', 'It is the lyre of Orpheus, the musician of Greek stories. In East Asia, Vega and Altair are the weaver and the herdsman of a famous tale, kept apart by the river of the Milky Way.'] },
    { id: 'aql', latin: 'Aquila', name: ['Águila', 'Eagle'],
      lines: [['Gam Aql', 'Alp Aql', 'Bet Aql'], ['Alp Aql', 'Del Aql', 'Lam Aql'], ['Del Aql', 'Zet Aql'], ['Del Aql', 'Eta Aql', 'The Aql']],
      kid: ['Altair tiene una estrellita a cada lado.', 'Altair has a little star on each side.'],
      find: ['Altair, con una estrella más débil a cada lado en una fila corta. Es la esquina sur del Triángulo de Verano (con Vega y Deneb).', 'Altair, with a fainter star on each side in a short row. It is the southern corner of the Summer Triangle (with Vega and Deneb).'],
      sci: ['Altair está cerca, a unos 17 años luz, y gira una vez cada 9 horas: tan rápido que es achatada.', 'Altair is close, about 17 light-years away, and spins once every 9 hours: so fast that it is flattened.'],
      story: ['Un águila en los relatos griegos: el ave que llevaba los rayos de Zeus.', 'An eagle in Greek stories: the bird that carried Zeus\'s thunderbolts.'] },
    { id: 'sco', latin: 'Scorpius', name: ['Escorpión', 'Scorpion'],
      lines: [['Bet1 Sco', 'Del Sco', 'Pi Sco', 'Rho Sco'], ['Del Sco', 'Sig Sco', 'Alp Sco', 'Tau Sco', 'Eps Sco', 'Mu1 Sco', 'Zet2 Sco', 'Eta Sco', 'The Sco', 'Iot1 Sco', 'Kap Sco', 'Lam Sco', 'Ups Sco']],
      kid: ['Una cola curva como un anzuelo, con una estrella roja.', 'A curved tail like a fishhook, with a red star.'],
      find: ['Una curva de estrellas como un anzuelo, con la roja Antares en el corazón. En California se ve bajo en el sur en las noches de verano; en Chile pasa casi por encima de la cabeza en las noches de invierno.', 'A curve of stars like a fishhook, with red Antares at its heart. In California it is low in the south on summer evenings; in Chile it passes almost overhead on winter evenings.'],
      sci: ['Antares es una supergigante roja; su nombre significa «rival de Marte» por su color. La Luna y los planetas pasan seguido por el Escorpión, porque está en la eclíptica, el camino del Sol.', 'Antares is a red supergiant; its name means "rival of Mars" because of its colour. The Moon and planets often pass through Scorpius, because it lies on the ecliptic, the Sun\'s path.'],
      story: ['En los relatos griegos es el escorpión que enfrentó a Orión. En Polinesia es el anzuelo con que Maui sacó islas del mar.', 'In Greek stories it is the scorpion that fought Orion. In Polynesia it is the fishhook Maui used to pull islands from the sea.'] },
    { id: 'sgr', latin: 'Sagittarius', name: ['Sagitario', 'Archer (the Teapot)'],
      lines: [['Gam2 Sgr', 'Del Sgr', 'Eps Sgr', 'Gam2 Sgr'], ['Del Sgr', 'Lam Sgr', 'Phi Sgr', 'Del Sgr'], ['Phi Sgr', 'Sig Sgr', 'Tau Sgr', 'Zet Sgr', 'Phi Sgr'], ['Zet Sgr', 'Eps Sgr']],
      kid: ['¡Parece una tetera!', 'It looks like a teapot!'],
      find: ['Al lado del Escorpión, hacia el este: ocho estrellas con forma de tetera. La Vía Láctea sale de su pico como vapor.', 'Next to Scorpius, toward the east: eight stars shaped like a teapot. The Milky Way rises from its spout like steam.'],
      sci: ['El centro de nuestra galaxia, la Vía Láctea, está en dirección a Sagitario, a unos 26.000 años luz. Allí hay un agujero negro gigante llamado Sagitario A*.', 'The centre of our galaxy, the Milky Way, lies toward Sagittarius, about 26,000 light-years away. A giant black hole called Sagittarius A* sits there.'],
      story: ['Los griegos vieron un arquero mitad hombre, mitad caballo (un centauro) que apunta al Escorpión.', 'The Greeks saw an archer, half man and half horse (a centaur), aiming at the Scorpion.'] },
    { id: 'leo', latin: 'Leo', name: ['Leo', 'Lion'],
      lines: [['Eps Leo', 'Mu Leo', 'Zet Leo', 'Gam1 Leo', 'Eta Leo', 'Alp Leo', 'The Leo', 'Bet Leo', 'Del Leo', 'Gam1 Leo'], ['Del Leo', 'The Leo']],
      kid: ['Un signo de pregunta al revés: la melena del león.', 'A backward question mark: the lion\'s mane.'],
      find: ['Noches de otoño en Chile, primavera en California: un signo de interrogación al revés (la Hoz) que termina en la brillante Régulo, y un triángulo que es la cola, con Denébola en la punta.', 'Spring evenings (autumn in Chile): a backward question mark (the Sickle) ending at bright Regulus, and a triangle for the tail, with Denebola at its tip.'],
      sci: ['Régulo está casi justo sobre la eclíptica, así que la Luna pasa seguido por delante de ella. La lluvia de meteoros Leónidas, en noviembre, parece salir de Leo.', 'Regulus lies almost exactly on the ecliptic, so the Moon often passes in front of it. The Leonid meteor shower in November seems to come from Leo.'],
      story: ['En los relatos griegos es el león de Nemea, vencido por Heracles.', 'In Greek stories it is the lion of Nemea, defeated by Heracles.'] },
    { id: 'gem', latin: 'Gemini', name: ['Géminis', 'Twins'],
      lines: [['Alp Gem', 'Tau Gem', 'Eps Gem', 'Mu Gem', 'Eta Gem'], ['Bet Gem', 'Ups Gem', 'Del Gem', 'Zet Gem', 'Gam Gem'], ['Alp Gem', 'Bet Gem']],
      kid: ['Dos estrellas brillantes juntas: los gemelos.', 'Two bright stars side by side: the twins.'],
      find: ['Dos estrellas brillantes una al lado de la otra, Cástor y Pólux, al noreste de Orión en las noches de verano en Chile e invierno en California.', 'Two bright stars side by side, Castor and Pollux, northeast of Orion on winter evenings (summer in Chile).'],
      sci: ['Cástor parece una estrella, pero son seis: tres parejas que giran unas alrededor de otras. Las Gemínidas, una de las mejores lluvias de meteoros, tienen su máximo cerca del 13 y 14 de diciembre.', 'Castor looks like one star but is six: three pairs circling each other. The Geminids, one of the best meteor showers, peak around December 13 and 14.'],
      story: ['Dos hermanos gemelos de los relatos griegos, Cástor y Pólux, protectores de los marineros.', 'Twin brothers of Greek stories, Castor and Pollux, protectors of sailors.'] },
    { id: 'tau', latin: 'Taurus', name: ['Tauro', 'Bull'],
      lines: [['Bet Tau', 'Eps Tau', 'Del1 Tau', 'Gam Tau', 'The2 Tau', 'Alp Tau', 'Zet Tau']],
      kid: ['Una V de estrellas con un ojo rojo.', 'A V of stars with a red eye.'],
      find: ['Sigue el cinturón de Orión hacia un lado hasta la anaranjada Aldebarán, el ojo del toro, en una V de estrellas (las Híades). Más allá, las Pléyades: un grupito como un cucharón diminuto.', 'Follow Orion\'s Belt to one side to orange Aldebaran, the bull\'s eye, in a V of stars (the Hyades). Further on are the Pleiades: a tiny cluster like a little dipper.'],
      sci: ['Las Pléyades son estrellas jóvenes que nacieron juntas, a unos 440 años luz; a simple vista se ven seis o siete y con binoculares, decenas. Aldebarán no es parte de las Híades: está delante, a unos 65 años luz.', 'The Pleiades are young stars born together, about 440 light-years away; the eye sees six or seven and binoculars show dozens. Aldebaran is not part of the Hyades: it is in front, about 65 light-years away.'],
      story: ['Los griegos vieron un toro. En castellano a las Pléyades también se les dice «las Siete Cabrillas».', 'The Greeks saw a bull. In Spanish the Pleiades are also called "las Siete Cabrillas" (the seven little goats).'] },
    { id: 'cma', latin: 'Canis Major', name: ['Can Mayor', 'Great Dog'],
      lines: [['Bet CMa', 'Alp CMa', 'Omi2 CMa', 'Del CMa', 'Eta CMa'], ['Del CMa', 'Eps CMa']],
      kid: ['Sirio es la estrella más brillante de la noche.', 'Sirius is the brightest star of the night.'],
      find: ['Sigue el cinturón de Orión hacia el otro lado hasta Sirio, la estrella más brillante del cielo nocturno.', 'Follow Orion\'s Belt the other way to Sirius, the brightest star of the night sky.'],
      sci: ['Sirio se ve tan brillante sobre todo porque está cerca: a unos 8,6 años luz. Tiene una compañera diminuta, Sirio B, una enana blanca.', 'Sirius looks so bright mostly because it is close: about 8.6 light-years away. It has a tiny companion, Sirius B, a white dwarf.'],
      story: ['El más grande de los dos perros de caza de Orión. En el antiguo Egipto, cuando Sirio volvía a salir antes del amanecer, anunciaba la crecida del Nilo.', 'The bigger of Orion\'s two hunting dogs. In ancient Egypt, Sirius rising again before dawn announced the yearly flood of the Nile.'] },
    { id: 'cmi', latin: 'Canis Minor', name: ['Can Menor', 'Little Dog'],
      lines: [['Alp CMi', 'Bet CMi']],
      kid: ['Proción es el perrito de Orión.', 'Procyon is Orion\'s little dog.'],
      find: ['Proción, una estrella brillante al este de Orión. Con Betelgeuse y Sirio forma el Triángulo de Invierno.', 'Procyon, a bright star east of Orion. With Betelgeuse and Sirius it makes the Winter Triangle.'],
      sci: ['Proción está a unos 11,5 años luz. Su nombre significa «antes del perro», porque (en el norte) sale un poco antes que Sirio.', 'Procyon is about 11.5 light-years away. Its name means "before the dog", because (in the north) it rises a little before Sirius.'],
      story: ['El perro pequeño del cazador Orión.', 'The small dog of Orion the hunter.'] },
    { id: 'aur', latin: 'Auriga', name: ['Auriga (el Cochero)', 'Charioteer'],
      lines: [['Alp Aur', 'Bet Aur', 'The Aur', 'Bet Tau', 'Iot Aur', 'Alp Aur']],
      kid: ['Capella es una estrella amarilla en un pentágono.', 'Capella is a yellow star in a five-sided shape.'],
      find: ['Capella, una estrella amarilla brillante, alta en las noches de invierno en California, en una esquina de una figura de cinco lados. Desde Chile se ve baja en el norte.', 'Capella, a bright yellow star high on winter evenings in California, at a corner of a five-sided shape. From Chile it is low in the north.'],
      sci: ['Capella son dos estrellas gigantes amarillas que giran una alrededor de la otra cada 104 días.', 'Capella is two yellow giant stars circling each other every 104 days.'],
      story: ['Un cochero en los relatos griegos. Capella significa «cabrita», y tres estrellas débiles a su lado son «los cabritos».', 'A charioteer in Greek stories. Capella means "little goat", and three faint stars beside it are "the kids" (young goats).'] },
    { id: 'per', latin: 'Perseus', name: ['Perseo', 'Perseus'],
      lines: [['Eta Per', 'Gam Per', 'Alp Per', 'Del Per', 'Eps Per', 'Xi Per', 'Zet Per'], ['Alp Per', 'Bet Per', 'Rho Per']],
      kid: ['Un arco de estrellas entre la W y las Pléyades.', 'An arc of stars between the W and the Pleiades.'],
      find: ['Entre Casiopea y las Pléyades, en las noches de otoño e invierno en California: un arco de estrellas alrededor de Mirfak.', 'Between Cassiopeia and the Pleiades, on autumn and winter evenings in California: an arc of stars around Mirfak.'],
      sci: ['Algol baja de brillo cada 2 días y 21 horas, cuando una estrella más débil pasa por delante de otra más brillante: se puede ver el cambio en unas horas. Las Perseidas, a mediados de agosto, parecen salir de Perseo.', 'Algol dims every 2 days and 21 hours, when a dimmer star passes in front of a brighter one: you can watch it change over a few hours. The Perseid meteors in mid-August seem to come from Perseus.'],
      story: ['Perseo es un héroe de los relatos griegos que rescató a la princesa Andrómeda.', 'Perseus is a hero of Greek stories who rescued Princess Andromeda.'] },
    { id: 'and', latin: 'Andromeda', name: ['Andrómeda', 'Andromeda'],
      lines: [['Alp And', 'Del And', 'Bet And', 'Gam1 And'], ['Bet And', 'Mu And', 'Nu And']],
      kid: ['Aquí hay otra galaxia, ¡muy lejos!', 'Another galaxy is here, very far away!'],
      find: ['Desde el Gran Cuadrado de Pegaso, sigue dos filas de estrellas hacia Perseo, en las noches de otoño.', 'From the Great Square of Pegasus, follow two rows of stars toward Perseus, on autumn evenings.'],
      sci: ['Cerca de Andrómeda se ve una manchita: la Galaxia de Andrómeda, con cientos de miles de millones de estrellas, a unos 2,5 millones de años luz. Es lo más lejano que la mayoría de la gente puede ver sin telescopio.', 'Near Andromeda you can see a faint smudge: the Andromeda Galaxy, hundreds of billions of stars about 2.5 million light-years away. It is the farthest thing most people can see without a telescope.'],
      story: ['En los relatos griegos, Andrómeda era una princesa, hija de Casiopea y Cefeo.', 'In Greek stories Andromeda was a princess, the daughter of Cassiopeia and Cepheus.'] },
    { id: 'peg', latin: 'Pegasus', name: ['Pegaso', 'Pegasus'],
      lines: [['Alp Peg', 'Bet Peg', 'Alp And', 'Gam Peg', 'Alp Peg'], ['Alp Peg', 'Zet Peg', 'The Peg', 'Eps Peg'], ['Bet Peg', 'Eta Peg']],
      kid: ['Cuatro estrellas que forman un cuadrado grande.', 'Four stars making a big square.'],
      find: ['En las noches de otoño en California (primavera en Chile): cuatro estrellas que forman un cuadrado grande, el Gran Cuadrado de Pegaso.', 'On autumn evenings in California (spring in Chile): four stars making a big square, the Great Square of Pegasus.'],
      sci: ['51 Pegasi fue la primera estrella parecida al Sol en la que se encontró un planeta, en 1995.', '51 Pegasi was the first Sun-like star found to have a planet, in 1995.'],
      story: ['Un caballo con alas en los relatos griegos.', 'A winged horse in Greek stories.'] },
    { id: 'boo', latin: 'Boötes', name: ['Boyero', 'Herdsman'],
      lines: [['Alp Boo', 'Eps Boo', 'Del Boo', 'Bet Boo', 'Gam Boo', 'Rho Boo', 'Alp Boo'], ['Alp Boo', 'Eta Boo']],
      kid: ['Arturo es una estrella anaranjada con forma de cometa (volantín).', 'Arcturus is an orange star at the bottom of a kite shape.'],
      find: ['Sigue la curva del mango de la Osa Mayor: «arco hacia Arturo», una estrella anaranjada muy brillante, en la punta de una figura de volantín.', 'Follow the curve of the Big Dipper\'s handle: "arc to Arcturus", a very bright orange star at the bottom of a kite shape.'],
      sci: ['Arturo es una gigante naranja a unos 37 años luz. Su luz se usó para encender las luces de la Feria Mundial de Chicago en 1933.', 'Arcturus is an orange giant about 37 light-years away. Its light was used to switch on the lights of the 1933 Chicago World\'s Fair.'],
      story: ['Un pastor que sigue a la Osa Mayor alrededor del polo.', 'A herdsman who follows the Great Bear around the pole.'] },
    { id: 'vir', latin: 'Virgo', name: ['Virgo', 'Virgo'],
      lines: [['Alp Vir', 'Gam Vir', 'Del Vir', 'Eps Vir'], ['Gam Vir', 'Eta Vir', 'Bet Vir'], ['Alp Vir', 'Zet Vir', 'Del Vir']],
      kid: ['Espiga es una estrella blanco-azulada.', 'Spica is a blue-white star.'],
      find: ['Desde Arturo, sigue la misma curva hasta Espiga, la estrella blanco-azulada de Virgo, en las noches de otoño en Chile (primavera en California).', 'From Arcturus, keep following the same curve to Spica ("speed on to Spica"), the blue-white star of Virgo, on spring evenings in California.'],
      sci: ['Espiga son dos estrellas muy calientes, tan juntas que se estiran en forma de huevo. En la dirección de Virgo hay un enorme cúmulo de galaxias.', 'Spica is two hot stars so close together that they are stretched into egg shapes. In the direction of Virgo lies a huge cluster of galaxies.'],
      story: ['Los griegos la relacionaban con la cosecha; Espiga es una espiga de trigo.', 'The Greeks linked her with the harvest; Spica means "ear of grain".'] },
    { id: 'crb', latin: 'Corona Borealis', name: ['Corona Boreal', 'Northern Crown'],
      lines: [['The CrB', 'Bet CrB', 'Alp CrB', 'Gam CrB', 'Del CrB', 'Eps CrB', 'Iot CrB']],
      kid: ['Un semicírculo de estrellas como una corona.', 'A half-circle of stars like a crown.'],
      find: ['Un semicírculo pequeño de estrellas entre Arturo y Vega, como una corona.', 'A small half-circle of stars between Arcturus and Vega, like a crown.'],
      sci: ['Su estrella más brillante, Alphecca, son dos estrellas que se eclipsan una a la otra cada 17 días.', 'Its brightest star, Alphecca, is two stars that eclipse each other every 17 days.'],
      story: ['Una corona en los relatos griegos: la corona de Ariadna.', 'A crown in Greek stories: the crown of Ariadne.'] },
    { id: 'her', latin: 'Hercules', name: ['Hércules', 'Hercules'],
      lines: [['Eps Her', 'Zet Her', 'Eta Her', 'Pi Her', 'Eps Her'], ['Zet Her', 'Bet Her'], ['Eps Her', 'Del Her']],
      kid: ['Cuatro estrellas en un cuadrado chueco.', 'Four stars in a lopsided square.'],
      find: ['Noches de verano en California, entre Vega y Arturo: cuatro estrellas en un cuadrado chueco (la Piedra Angular).', 'Summer evenings, between Vega and Arcturus: four stars in a lopsided square (the Keystone).'],
      sci: ['En un lado de la Piedra Angular, los binoculares muestran una bolita borrosa, M13: un cúmulo globular de cientos de miles de estrellas, a unos 22.000 años luz. En 1974 se envió un mensaje de radio hacia M13 desde el radiotelescopio de Arecibo.', 'On one side of the Keystone, binoculars show a fuzzy ball, M13: a globular cluster of hundreds of thousands of stars, about 22,000 light-years away. In 1974 a radio message was sent toward M13 from the Arecibo telescope.'],
      story: ['Heracles (Hércules), el héroe más fuerte de los relatos griegos.', 'Heracles (Hercules), the strongest hero of Greek stories.'] },
    { id: 'dra', latin: 'Draco', name: ['Dragón', 'Dragon'],
      lines: [['Gam Dra', 'Bet Dra', 'Nu2 Dra', 'Xi Dra', 'Gam Dra'], ['Xi Dra', 'Del Dra', 'Zet Dra', 'Eta Dra', 'The Dra', 'Iot Dra', 'Alp Dra', 'Kap Dra', 'Lam Dra']],
      kid: ['Una fila larga de estrellas que serpentea.', 'A long winding line of stars.'],
      find: ['Una fila larga de estrellas débiles que serpentea entre la Osa Mayor y la Osa Menor; su cabeza son cuatro estrellas cerca de Vega.', 'A long, faint line of stars winding between the Big and Little Dippers; its head is four stars near Vega.'],
      sci: ['Thuban, en el Dragón, era la estrella polar hace unos 4.700 años, cuando se construían las pirámides de Egipto.', 'Thuban, in Draco, was the pole star about 4,700 years ago, when the pyramids of Egypt were being built.'],
      story: ['Un dragón de los relatos griegos que cuidaba unas manzanas de oro.', 'A dragon of Greek stories that guarded golden apples.'] },
    { id: 'cep', latin: 'Cepheus', name: ['Cefeo', 'Cepheus'],
      lines: [['Alp Cep', 'Bet Cep', 'Gam Cep', 'Iot Cep', 'Zet Cep', 'Alp Cep'], ['Bet Cep', 'Iot Cep']],
      kid: ['Parece el dibujo de una casita.', 'It looks like a drawing of a little house.'],
      find: ['Una figura como el dibujo de una casa simple, cerca de Casiopea y Polaris.', 'A shape like a simple drawing of a house, near Cassiopeia and Polaris.'],
      sci: ['Delta Cephei cambia de brillo cada 5 días y 9 horas. Con estrellas como ella (las cefeidas) se miden distancias a otras galaxias: la regla la encontró Henrietta Leavitt en 1912.', 'Delta Cephei changes brightness every 5 days and 9 hours. Stars like it (Cepheids) are used to measure distances to other galaxies: Henrietta Leavitt found the rule in 1912.'],
      story: ['El rey Cefeo, esposo de Casiopea y padre de Andrómeda.', 'King Cepheus, husband of Cassiopeia and father of Andromeda.'] },
    { id: 'del', latin: 'Delphinus', name: ['Delfín', 'Dolphin'],
      lines: [['Eps Del', 'Bet Del', 'Alp Del', 'Gam2 Del', 'Del Del', 'Bet Del']],
      kid: ['Un rombo chiquito con cola: un delfín.', 'A small diamond with a tail: a dolphin.'],
      find: ['Un rombo pequeño y ordenado con una colita, cerca de Altair, en las noches de verano en California.', 'A small, neat diamond with a tail, near Altair, on summer evenings.'],
      sci: ['Dos de sus estrellas se llaman Sualocin y Rotanev: al revés dicen Nicolaus Venator, el nombre en latín de Niccolò Cacciatore, ayudante del observatorio de Palermo, que las nombró en 1814.', 'Two of its stars are called Sualocin and Rotanev: backward they spell Nicolaus Venator, the Latin name of Niccolò Cacciatore, an assistant at Palermo Observatory, who named them in 1814.'],
      story: ['Un delfín de los relatos griegos que ayudó al músico Arión.', 'A dolphin of Greek stories that helped the musician Arion.'] },
    { id: 'crv', latin: 'Corvus', name: ['Cuervo', 'Crow'],
      lines: [['Gam Crv', 'Del Crv', 'Bet Crv', 'Eps Crv', 'Gam Crv'], ['Eps Crv', 'Alp Crv']],
      kid: ['Cuatro estrellas como una vela de barco.', 'Four stars like a boat\'s sail.'],
      find: ['Una figura pequeña de cuatro lados, como una vela, al oeste de Espiga.', 'A small four-sided figure, like a sail, west of Spica.'],
      sci: ['Muy cerca están las Galaxias Antena: dos galaxias que están chocando (se necesita telescopio).', 'Close by are the Antennae Galaxies: two galaxies colliding (a telescope is needed).'],
      story: ['Un cuervo de los relatos griegos, enviado por Apolo a buscar agua.', 'A crow of Greek stories, sent by Apollo to fetch water.'] },
    { id: 'lep', latin: 'Lepus', name: ['Liebre', 'Hare'],
      lines: [['Mu Lep', 'Alp Lep', 'Bet Lep', 'Eps Lep'], ['Alp Lep', 'Zet Lep', 'Eta Lep'], ['Bet Lep', 'Gam Lep', 'Del Lep']],
      kid: ['Una liebre a los pies de Orión.', 'A hare at Orion\'s feet.'],
      find: ['Justo a los pies de Orión: una figura pequeña de una liebre.', 'Right at Orion\'s feet: a small figure of a hare.'],
      sci: ['Su estrella más brillante es Arneb, que en árabe significa «la liebre».', 'Its brightest star is Arneb, Arabic for "the hare".'],
      story: ['Una liebre perseguida por los perros de Orión.', 'A hare chased by Orion\'s dogs.'] },
    { id: 'ari', latin: 'Aries', name: ['Aries', 'Ram'],
      lines: [['Alp Ari', 'Bet Ari', 'Gam2 Ari']],
      kid: ['Tres estrellas en una fila corta y doblada.', 'Three stars in a short bent line.'],
      find: ['Tres estrellas en una fila corta y doblada, entre las Pléyades y el Gran Cuadrado de Pegaso.', 'Three stars in a short bent line between the Pleiades and the Great Square of Pegasus.'],
      sci: ['Hace unos 2.000 años, el Sol estaba en Aries en el equinoccio de marzo. Por el bamboleo del eje de la Tierra (la precesión), hoy ese punto está en Piscis.', 'About 2,000 years ago the Sun was in Aries at the March equinox. Because Earth\'s axis wobbles (precession), that point is now in Pisces.'],
      story: ['Un carnero de vellón de oro en los relatos griegos.', 'A ram with a golden fleece in Greek stories.'] },
    { id: 'cru', latin: 'Crux', name: ['Cruz del Sur', 'Southern Cross'], south: true,
      lines: [['Alp1 Cru', 'Gam Cru'], ['Bet Cru', 'Del Cru']],
      kid: ['Cuatro estrellas en cruz: ¡apunta al sur!', 'Four stars in a cross: it points south!'],
      find: ['En Chile, mira al sur: cuatro estrellas brillantes en una cruz pequeña con forma de volantín, y una quinta más débil. Dos estrellas muy brillantes a su lado (los Punteros, Alfa y Beta Centauri) apuntan hacia ella. Desde Santa Clara nunca sale.', 'In Chile, look south: four bright stars in a small kite-shaped cross, plus a fainter fifth. Two very bright stars beside it (the Pointers, Alpha and Beta Centauri) point to it. From Santa Clara it never rises.'],
      sci: ['Es la más pequeña de las 88 constelaciones. Alarga su brazo largo unas cuatro veces y media hacia abajo y llegas al polo sur del cielo; baja derecho al horizonte y ahí está el sur. Gácrux, la de arriba, es una gigante roja; las otras son estrellas azules y calientes.', 'It is the smallest of the 88 constellations. Extend its long arm about four and a half times and you reach the south pole of the sky; drop straight down to the horizon and that is south. Gacrux, the top star, is a red giant; the others are hot blue stars.'],
      story: ['Aparece en las banderas de Australia, Nueva Zelanda, Brasil, Papúa Nueva Guinea y Samoa. En los Andes se llama Chakana; para los mapuche es Pünon Choike, la huella del choique (el ñandú).', 'It is on the flags of Australia, New Zealand, Brazil, Papua New Guinea and Samoa. In the Andes it is called Chakana; for the Mapuche it is Pünon Choike, the footprint of the choique (the rhea).'] },
    { id: 'cen', latin: 'Centaurus', name: ['Centauro', 'Centaur'], south: true,
      lines: [['Alp1 Cen', 'Bet Cen', 'Eps Cen', 'Zet Cen', 'Eta Cen', 'Kap Cen'], ['Eps Cen', 'Gam Cen', 'Del Cen'], ['Zet Cen', 'Iot Cen', 'The Cen']],
      kid: ['Aquí está la estrella más cercana: Alfa Centauri.', 'The nearest star is here: Alpha Centauri.'],
      find: ['Dos estrellas muy brillantes juntas en el cielo del sur, al lado de la Cruz: Alfa y Beta Centauri, los Punteros. Mejor en las noches de otoño en Chile (abril a junio). Desde Santa Clara no se ven.', 'Two very bright stars together in the southern sky, beside the Cross: Alpha and Beta Centauri, the Pointers. Best on autumn evenings in Chile (April to June). They cannot be seen from Santa Clara.'],
      sci: ['Alfa Centauri es el sistema de estrellas más cercano al Sol: unos 4,37 años luz. Su compañera débil, Próxima Centauri, a 4,24 años luz, es la estrella más cercana y tiene al menos un planeta. Omega Centauri, el cúmulo globular más grande de nuestra galaxia, se ve como una estrella borrosa.', 'Alpha Centauri is the closest star system to the Sun: about 4.37 light-years. Its faint companion, Proxima Centauri, 4.24 light-years away, is the nearest single star and has at least one planet. Omega Centauri, the biggest globular cluster of our galaxy, looks like a fuzzy star.'],
      story: ['Un centauro de los relatos griegos, que muchos identifican con Quirón, un maestro sabio.', 'A centaur of Greek stories, often said to be Chiron, a wise teacher.'] },
    { id: 'car', latin: 'Carina', name: ['Quilla', 'Keel'], south: true,
      lines: [['Alp Car', 'Bet Car', 'Ups Car', 'The Car'], ['Alp Car', 'Eps Car', 'Iot Car', 'The Car']],
      kid: ['Canopo es la segunda estrella más brillante.', 'Canopus is the second-brightest star.'],
      find: ['Canopo, la segunda estrella más brillante de la noche, muy al sur de Sirio. En Chile está alta en las noches de verano; desde Santa Clara apenas roza el horizonte sur.', 'Canopus, the second-brightest star of the night, far south of Sirius. In Chile it is high on summer evenings; from Santa Clara it only grazes the southern horizon.'],
      sci: ['Las naves espaciales han usado Canopo como estrella guía para saber hacia dónde apuntan. En la Quilla está la Nebulosa de Eta Carinae, más grande y brillante que la de Orión. Dos estrellas de la Quilla y dos de la Vela forman la Falsa Cruz, más grande y débil que la verdadera.', 'Spacecraft have used Canopus as a guide star to know which way they point. Carina holds the Eta Carinae Nebula, bigger and brighter than the Orion Nebula. Two stars of Carina and two of Vela make the False Cross, bigger and dimmer than the real one.'],
      story: ['La quilla del barco Argo de los relatos griegos. La antigua constelación Argo Navis fue dividida en la Quilla, la Vela y la Popa por Nicolas-Louis de Lacaille hacia 1750, quien observó el cielo del sur desde Ciudad del Cabo.', 'The keel of the ship Argo of Greek stories. The old constellation Argo Navis was split into the Keel, the Sails and the Stern by Nicolas-Louis de Lacaille around 1750, who mapped the southern sky from Cape Town.'] },
    { id: 'vel', latin: 'Vela', name: ['Vela', 'Sails'], south: true,
      lines: [['Gam2 Vel', 'Del Vel', 'Kap Vel', 'Phi Vel', 'Mu Vel', 'Lam Vel', 'Gam2 Vel']],
      kid: ['Las velas de un barco antiguo.', 'The sails of an old ship.'],
      find: ['Entre la Cruz del Sur y Canopo. Dos de sus estrellas forman la mitad de la Falsa Cruz.', 'Between the Southern Cross and Canopus. Two of its stars make half of the False Cross.'],
      sci: ['Gamma Velorum (Regor) tiene la estrella Wolf-Rayet más brillante del cielo: una estrella muy caliente que va soltando sus capas de afuera.', 'Gamma Velorum (Regor) holds the brightest Wolf-Rayet star in the sky: a very hot star shedding its outer layers.'],
      story: ['Las velas del barco Argo de los relatos griegos.', 'The sails of the ship Argo of Greek stories.'] },
    { id: 'tra', latin: 'Triangulum Australe', name: ['Triángulo Austral', 'Southern Triangle'], south: true,
      lines: [['Alp TrA', 'Bet TrA', 'Gam TrA', 'Alp TrA']],
      kid: ['Tres estrellas en un triángulo.', 'Three stars in a triangle.'],
      find: ['Cerca de Alfa Centauri, tres estrellas forman un triángulo claro.', 'Near Alpha Centauri, three stars make a clear triangle.'],
      sci: ['Su estrella más brillante, Atria, es una gigante anaranjada.', 'Its brightest star, Atria, is an orange giant.'],
      story: ['La nombraron navegantes holandeses (Keyser y de Houtman) que dibujaron las estrellas del sur hacia 1600.', 'Named by Dutch navigators (Keyser and de Houtman) who charted the southern stars around 1600.'] }
  ];

  /* "Spotted it tonight?" — a parent confirms each one with the PIN.
     target: what to look up for "visible tonight" ('moon', a planet
     id, a star name, a constellation id, a DEEP id, or none). little:
     shown to the youngest. south: only from the southern hemisphere. */
  var SPOT = [
    { id: 'moon', icon: 'moon', little: true, target: { t: 'moon' }, name: ['La Luna', 'The Moon'],
      how: ['Busca la Luna esta noche y fíjate en su forma. ¿Está creciendo o menguando?', 'Find the Moon tonight and look at its shape. Is it growing or shrinking?'] },
    { id: 'venus', icon: 'planet', little: true, target: { t: 'planet', id: 'venus' }, name: ['Venus, el lucero', 'Venus, the morning or evening star'],
      how: ['Lo más brillante después de la Luna, cerca del horizonte al anochecer o al amanecer. No titila.', 'The brightest thing after the Moon, low in the sky at dusk or dawn. It does not twinkle.'] },
    { id: 'jupiter', icon: 'planet', little: true, target: { t: 'planet', id: 'jupiter' }, name: ['Júpiter', 'Jupiter'],
      how: ['Un punto muy brillante y quieto. Con binoculares apoyados, busca sus lunas como puntitos en fila.', 'A very bright, steady point. With binoculars held still, look for its moons as tiny dots in a row.'] },
    { id: 'mars', icon: 'planet', target: { t: 'planet', id: 'mars' }, name: ['Marte', 'Mars'],
      how: ['Un punto anaranjado-rojizo que no titila.', 'An orange-red point that does not twinkle.'] },
    { id: 'saturn', icon: 'planet', target: { t: 'planet', id: 'saturn' }, name: ['Saturno', 'Saturn'],
      how: ['Un punto amarillento y quieto. Con un telescopio pequeño, ¡los anillos!', 'A steady yellowish point. With a small telescope: the rings!'] },
    { id: 'mercury', icon: 'planet', target: { t: 'planet', id: 'mercury' }, name: ['Mercurio', 'Mercury'],
      how: ['Difícil: bajo sobre el horizonte, justo después de la puesta del Sol o antes de que salga. Pocas personas lo han visto.', 'Hard: low over the horizon, just after sunset or before sunrise. Few people have ever seen it.'] },
    { id: 'orion', icon: 'const', little: true, target: { t: 'const', id: 'ori' }, name: ['Orión y su cinturón', 'Orion and his belt'],
      how: ['Tres estrellas en fila (las Tres Marías) con una estrella roja y una azul a los lados.', 'Three stars in a row with a red star and a blue star on either side.'] },
    { id: 'dipper', icon: 'const', little: true, north: true, target: { t: 'const', id: 'uma' }, name: ['La Osa Mayor (el cucharón)', 'The Big Dipper'],
      how: ['Siete estrellas con forma de cucharón, en el norte.', 'Seven stars shaped like a ladle, in the north.'] },
    { id: 'polaris', icon: 'star', north: true, target: { t: 'star', id: 'Alp UMi' }, name: ['Polaris, la estrella polar', 'Polaris, the North Star'],
      how: ['Usa los Punteros de la Osa Mayor. Debajo de Polaris está el norte.', 'Use the Pointers of the Big Dipper. Below Polaris is north.'] },
    { id: 'cassiopeia', icon: 'const', north: true, target: { t: 'const', id: 'cas' }, name: ['La W de Casiopea', 'The W of Cassiopeia'],
      how: ['Una W de cinco estrellas, al otro lado de Polaris frente al cucharón.', 'A W of five stars, across Polaris from the Dipper.'] },
    { id: 'pleiades', icon: 'cluster', target: { t: 'deep', id: 'm45' }, name: ['Las Pléyades', 'The Pleiades'],
      how: ['Un grupito de estrellas como un cucharón diminuto. ¿Cuántas cuentas? Con binoculares, ¡muchas más!', 'A tiny group of stars like a little dipper. How many can you count? With binoculars, many more!'] },
    { id: 'sirius', icon: 'star', little: true, target: { t: 'star', id: 'Alp CMa' }, name: ['Sirio, la estrella más brillante', 'Sirius, the brightest star'],
      how: ['Sigue el cinturón de Orión. Cerca del horizonte, Sirio titila con muchos colores.', 'Follow Orion\'s Belt. Near the horizon Sirius twinkles in many colours.'] },
    { id: 'triangle', icon: 'const', target: { t: 'star', id: 'Alp Lyr' }, name: ['El Triángulo de Verano', 'The Summer Triangle'],
      how: ['Tres estrellas brillantes en un triángulo grande: Vega, Deneb y Altair.', 'Three bright stars in a big triangle: Vega, Deneb and Altair.'] },
    { id: 'scorpius', icon: 'const', target: { t: 'const', id: 'sco' }, name: ['El Escorpión y Antares', 'Scorpius and Antares'],
      how: ['Una cola curva como anzuelo con una estrella roja en el corazón.', 'A curved tail like a fishhook with a red star at its heart.'] },
    { id: 'andromeda', icon: 'galaxy', target: { t: 'deep', id: 'm31' }, name: ['La Galaxia de Andrómeda', 'The Andromeda Galaxy'],
      how: ['Necesitas un lugar oscuro y binoculares: una manchita alargada cerca de Andrómeda. Su luz salió hace 2,5 millones de años.', 'You need a dark place and binoculars: a small oval smudge near Andromeda. Its light left 2.5 million years ago.'] },
    { id: 'milkyway', icon: 'galaxy', target: { t: 'none' }, name: ['La Vía Láctea', 'The Milky Way'],
      how: ['Lejos de las luces de la ciudad, sin Luna: una franja pálida que cruza el cielo. Es nuestra galaxia vista desde adentro.', 'Far from city lights, with no Moon: a pale band across the sky. It is our own galaxy seen from inside.'] },
    { id: 'meteor', icon: 'meteor', target: { t: 'none' }, name: ['Una estrella fugaz', 'A shooting star'],
      how: ['Un granito de polvo que se quema en el aire a gran velocidad. Hay más en las noches de lluvias de meteoros.', 'A grain of dust burning up in the air at great speed. There are more on meteor shower nights.'] },
    { id: 'crux', icon: 'const', little: true, south: true, target: { t: 'const', id: 'cru' }, name: ['La Cruz del Sur', 'The Southern Cross'],
      how: ['En Chile, mirando al sur: cuatro estrellas brillantes en cruz. Cuidado con la Falsa Cruz, más grande y débil.', 'In Chile, looking south: four bright stars in a cross. Watch out for the False Cross, bigger and dimmer.'] },
    { id: 'pointers', icon: 'star', south: true, target: { t: 'star', id: 'Alp1 Cen' }, name: ['Alfa Centauri, la estrella más cercana', 'Alpha Centauri, the nearest star'],
      how: ['Las dos estrellas muy brillantes al lado de la Cruz del Sur. La más brillante es Alfa Centauri.', 'The two very bright stars beside the Southern Cross. The brighter one is Alpha Centauri.'] },
    { id: 'lmc', icon: 'galaxy', south: true, target: { t: 'deep', id: 'lmc' }, name: ['La Nube Grande de Magallanes', 'The Large Magellanic Cloud'],
      how: ['En un lugar oscuro de Chile: una nube pálida que no se mueve con el viento. Es otra galaxia, a unos 160.000 años luz.', 'From a dark place in Chile: a pale cloud that does not drift with the wind. It is another galaxy, about 160,000 light-years away.'] },
    { id: 'smc', icon: 'galaxy', south: true, target: { t: 'deep', id: 'smc' }, name: ['La Nube Pequeña de Magallanes', 'The Small Magellanic Cloud'],
      how: ['Más pequeña y débil que la Nube Grande, también lejos del polo sur del cielo. Otra galaxia, a unos 200.000 años luz.', 'Smaller and fainter than the Large Cloud, also near the south pole of the sky. Another galaxy, about 200,000 light-years away.'] },
    { id: 'canopus', icon: 'star', south: true, target: { t: 'star', id: 'Alp Car' }, name: ['Canopo', 'Canopus'],
      how: ['La segunda estrella más brillante de la noche, muy al sur de Sirio.', 'The second-brightest star of the night, far south of Sirius.'] }
  ];

  // Meteor showers: the peak night (month, day) and where they seem to come from.
  var SHOWERS = [
    { id: 'qua', m: 1, d: 3, name: ['Cuadrántidas', 'Quadrantids'], from: ['cerca del Boyero', 'near Boötes'] },
    { id: 'lyr', m: 4, d: 22, name: ['Líridas', 'Lyrids'], from: ['cerca de Vega', 'near Vega'] },
    { id: 'eta', m: 5, d: 6, name: ['Eta Acuáridas', 'Eta Aquariids'], from: ['Acuario, mejor desde Chile', 'Aquarius, best from the south'] },
    { id: 'per', m: 8, d: 12, name: ['Perseidas', 'Perseids'], from: ['Perseo', 'Perseus'] },
    { id: 'ori', m: 10, d: 21, name: ['Oriónidas', 'Orionids'], from: ['Orión', 'Orion'] },
    { id: 'leo', m: 11, d: 17, name: ['Leónidas', 'Leonids'], from: ['Leo', 'Leo'] },
    { id: 'gem', m: 12, d: 13, name: ['Gemínidas', 'Geminids'], from: ['Géminis', 'Gemini'] }
  ];

  /* Observatories: real places, plain facts. lat/lon for the distance
     from Santiago (or from home for Lick). art: which drawing. */
  var OBSERVATORIES = [
    { id: 'alma', art: 'dishes', lat: -23.03, lon: -67.75, alt: 5000, name: ['ALMA', 'ALMA'],
      place: ['Llano de Chajnantor, cerca de San Pedro de Atacama (Región de Antofagasta)', 'Chajnantor plateau, near San Pedro de Atacama (Antofagasta Region)'],
      facts: [
        ['66 antenas que trabajan juntas como un solo telescopio gigante. Las antenas se mueven en camiones especiales para juntarlas o separarlas hasta 16 km.', '66 antennas work together as one giant telescope. Special trucks move them closer together or up to 16 km apart.'],
        ['No ve la luz que ven nuestros ojos: capta ondas milimétricas, que muestran el gas y el polvo frío donde nacen estrellas y planetas.', 'It does not see the light our eyes see: it picks up millimetre waves, which show the cold gas and dust where stars and planets are born.'],
        ['Está a unos 5.000 metros de altura, donde el aire es muy seco. Se inauguró en 2013. Participó en la primera foto de un agujero negro (2019).', 'It stands about 5,000 metres high, where the air is very dry. It opened in 2013, and took part in the first picture of a black hole (2019).']
      ] },
    { id: 'paranal', art: 'domes', lat: -24.63, lon: -70.40, alt: 2635, name: ['Observatorio Paranal (VLT)', 'Paranal Observatory (VLT)'],
      place: ['Cerro Paranal, desierto de Atacama (Región de Antofagasta)', 'Cerro Paranal, Atacama Desert (Antofagasta Region)'],
      facts: [
        ['El VLT («Telescopio Muy Grande») son cuatro telescopios con espejos de 8,2 metros, que pueden trabajar juntos.', 'The VLT ("Very Large Telescope") is four telescopes with 8.2-metre mirrors, which can work together.'],
        ['Sus cuatro telescopios tienen nombres en mapudungun: Antu (el Sol), Kueyen (la Luna), Melipal (la Cruz del Sur) y Yepun (Venus).', 'Its four telescopes have names in Mapudungun: Antu (the Sun), Kueyen (the Moon), Melipal (the Southern Cross) and Yepun (Venus).'],
        ['Con el VLT se tomó, en 2004, la primera imagen directa de un planeta fuera del sistema solar.', 'In 2004 the VLT took the first direct picture of a planet outside the solar system.']
      ] },
    { id: 'lasilla', art: 'domes', lat: -29.26, lon: -70.73, alt: 2400, name: ['Observatorio La Silla', 'La Silla Observatory'],
      place: ['Cerro La Silla, en el borde sur del desierto de Atacama (Región de Coquimbo)', 'Cerro La Silla, on the southern edge of the Atacama Desert (Coquimbo Region)'],
      facts: [
        ['Fue el primer observatorio del Observatorio Europeo Austral (ESO) en Chile; funciona desde la década de 1960.', 'It was the first observatory of the European Southern Observatory (ESO) in Chile, working since the 1960s.'],
        ['Su instrumento HARPS mide cómo una estrella se mece por el tirón de sus planetas, y así ha encontrado muchos planetas en otras estrellas.', 'Its HARPS instrument measures how a star wobbles from the tug of its planets, and has found many planets around other stars.']
      ] },
    { id: 'rubin', art: 'survey', lat: -30.24, lon: -70.74, alt: 2700, name: ['Observatorio Vera C. Rubin', 'Vera C. Rubin Observatory'],
      place: ['Cerro Pachón (Región de Coquimbo)', 'Cerro Pachón (Coquimbo Region)'],
      facts: [
        ['Tiene la cámara más grande construida para la astronomía: 3.200 megapíxeles.', 'It has the largest camera ever built for astronomy: 3,200 megapixels.'],
        ['Fotografía todo el cielo del sur cada pocas noches, para ver qué cambia: asteroides, estrellas que explotan y más. Mostró sus primeras imágenes en 2025.', 'It photographs the whole southern sky every few nights to see what changes: asteroids, exploding stars and more. It showed its first images in 2025.']
      ] },
    { id: 'elt', art: 'big', lat: -24.59, lon: -70.19, alt: 3046, name: ['ELT (en construcción)', 'ELT (being built)'],
      place: ['Cerro Armazones, cerca de Paranal (Región de Antofagasta)', 'Cerro Armazones, near Paranal (Antofagasta Region)'],
      facts: [
        ['El Telescopio Extremadamente Grande tendrá un espejo de 39 metros, hecho de 798 piezas hexagonales.', 'The Extremely Large Telescope will have a 39-metre mirror made of 798 hexagonal pieces.']
      ] },
    { id: 'lick', art: 'refractor', home: true, lat: 37.34, lon: -121.64, alt: 1283, name: ['Observatorio Lick', 'Lick Observatory'],
      place: ['Monte Hamilton, al este de San José, California: se ve desde Santa Clara en un día claro', 'Mount Hamilton, east of San José, California: you can see it from Santa Clara on a clear day'],
      facts: [
        ['Terminado en 1888, fue el primer observatorio permanente en la cima de una montaña.', 'Finished in 1888, it was the first permanent mountaintop observatory.'],
        ['Su Gran Refractor tiene un lente de 91 cm (36 pulgadas): fue el telescopio de lente más grande del mundo cuando se construyó.', 'Its Great Refractor has a 91 cm (36-inch) lens: it was the largest lens telescope in the world when it was built.']
      ] }
  ];

  // Why northern Chile, in a few plain reasons.
  var WHY_CHILE = [
    ['Aire muy seco: el desierto de Atacama es de los lugares más secos del mundo, y el vapor de agua tapa parte de la luz de las estrellas.', 'Very dry air: the Atacama Desert is one of the driest places on Earth, and water vapour blocks some of the light from the stars.'],
    ['Altura: los cerros están sobre gran parte del aire, que hace titilar las estrellas.', 'Height: the mountains are above much of the air that makes stars twinkle.'],
    ['Cielos oscuros y despejados casi todas las noches del año, lejos de las luces de las ciudades.', 'Dark, clear skies on most nights of the year, far from city lights.'],
    ['Desde el hemisferio sur se ve el centro de la Vía Láctea muy alto y las Nubes de Magallanes, que no se ven desde el norte.', 'From the southern hemisphere the centre of the Milky Way passes high overhead, and the Magellanic Clouds are visible; they cannot be seen from the north.']
  ];

  // The sky of the Andes and of the Mapuche, as plain facts.
  var ANDEAN = [
    { id: 'chakana', name: ['Chakana y Pünon Choike', 'Chakana and Pünon Choike'],
      text: ['La Cruz del Sur se llama Chakana en los Andes. Para los mapuche es Pünon Choike, la huella del choique (el ñandú), por la forma de sus cuatro estrellas.', 'The Southern Cross is called Chakana in the Andes. For the Mapuche it is Pünon Choike, the footprint of the choique (the rhea), from the shape of its four stars.'] },
    { id: 'river', name: ['El río del cielo', 'The river in the sky'],
      text: ['Los mapuche llaman a la Vía Láctea Wenu Leufu, «el río de arriba». En quechua se llama Mayu, «río».', 'The Mapuche call the Milky Way Wenu Leufu, "the river above". In Quechua it is Mayu, "river".'] },
    { id: 'llama', name: ['La llama de las manchas oscuras', 'The llama in the dark clouds'],
      text: ['En los Andes, además de unir estrellas, se miran las manchas oscuras de la Vía Láctea (nubes de polvo). Una de ellas es Yacana, una llama; sus ojos son Alfa y Beta Centauri.', 'In the Andes people also look at the dark patches of the Milky Way (clouds of dust), not just the stars. One of them is Yacana, a llama; its eyes are Alpha and Beta Centauri.'] },
    { id: 'pleiades', name: ['Las Pléyades y la siembra', 'The Pleiades and planting'],
      text: ['En los Andes de Perú y Bolivia, los campesinos miran las Pléyades antes del amanecer en junio: si se ven débiles, suele venir un año con menos lluvia, y siembran las papas más tarde. Científicos explicaron en el año 2000 por qué funciona: nubes altas muy delgadas las hacen ver débiles.', 'In the Andes of Peru and Bolivia, farmers look at the Pleiades before dawn in June: if they look dim, a drier year often follows and they plant potatoes later. Scientists explained in 2000 why this works: thin high clouds make them look dim.'] },
    { id: 'solstice', name: ['Wiñoy Tripantu e Inti Raymi', 'Wiñoy Tripantu and Inti Raymi'],
      text: ['En el solsticio de junio, la noche más larga del año en Chile, los mapuche celebran Wiñoy Tripantu, el regreso del Sol, y en los Andes se celebra Inti Raymi, la fiesta del Sol. Desde ese día, los días se alargan.', 'At the June solstice, the longest night of the year in Chile, the Mapuche celebrate Wiñoy Tripantu, the return of the Sun, and in the Andes people celebrate Inti Raymi, the festival of the Sun. From that day on, days get longer.'] }
  ];

  /* Quizzes. Each question: q [es,en], a: answers (the first is right;
     they are shuffled), moon: draw this phase angle instead of text.
     tiers: who gets the quiz. */
  var QUIZZES = [
    { id: 'moon', name: ['Las fases de la Luna', 'Moon phases'], tiers: ['beginner', 'intermediate', 'advanced', 'expert'], qs: [
      { moon: 180, q: ['¿Cómo se llama esta Luna?', 'What is this Moon called?'], a: [['Luna llena', 'Full Moon'], ['Luna nueva', 'New Moon'], ['Cuarto creciente', 'First quarter']] },
      { moon: 90, q: ['¿Cómo se llama esta Luna?', 'What is this Moon called?'], a: [['Cuarto creciente', 'First quarter'], ['Luna llena', 'Full Moon'], ['Luna nueva', 'New Moon']] },
      { moon: 40, q: ['¿Cómo se llama esta Luna delgadita?', 'What is this thin Moon called?'], a: [['Luna creciente', 'Waxing crescent'], ['Luna llena', 'Full Moon'], ['Gibosa menguante', 'Waning gibbous']] },
      { moon: 270, q: ['¿Cómo se llama esta Luna?', 'What is this Moon called?'], a: [['Cuarto menguante', 'Last quarter'], ['Luna llena', 'Full Moon'], ['Luna creciente', 'Waxing crescent']], older: true },
      { q: ['¿La Luna tiene luz propia?', 'Does the Moon make its own light?'], a: [['No, refleja la luz del Sol', 'No, it reflects sunlight'], ['Sí, como una ampolleta', 'Yes, like a light bulb'], ['Sí, de noche', 'Yes, at night']] },
      { q: ['¿Cuánto tiempo pasa de una Luna llena a la siguiente?', 'How long is it from one full moon to the next?'], a: [['Casi un mes (29 días y medio)', 'About a month (29½ days)'], ['Una semana', 'A week'], ['Un año', 'A year']] },
      { q: ['Si la parte iluminada crece cada noche, la Luna está…', 'If the lit part grows each night, the Moon is…'], a: [['Creciendo (creciente)', 'Waxing (growing)'], ['Menguando', 'Waning (shrinking)'], ['Apagándose', 'Switching off']] },
      { q: ['¿Qué viene después de la Luna llena?', 'What comes after the full moon?'], a: [['Gibosa menguante', 'Waning gibbous'], ['Luna nueva', 'New Moon'], ['Cuarto creciente', 'First quarter']], older: true },
      { q: ['¿Por qué vemos siempre la misma cara de la Luna?', 'Why do we always see the same face of the Moon?'], a: [['Gira una vez cada vez que da una vuelta a la Tierra', 'It spins once for each trip around Earth'], ['No gira nada', 'It does not spin at all'], ['La otra cara es invisible', 'The other side is invisible']], older: true },
      { q: ['¿Por qué cambia la forma de la Luna?', 'Why does the Moon change shape?'], a: [['Vemos distinta parte de su lado iluminado por el Sol', 'We see different amounts of its sunlit side'], ['La sombra de la Tierra la tapa', 'Earth\'s shadow covers it'], ['Las nubes la tapan', 'Clouds cover it']], older: true },
      { q: ['Desde Chile, la Luna creciente se ve iluminada por el lado…', 'From Chile, a waxing Moon is lit on the…'], a: [['Izquierdo (al revés que en California)', 'Left side (opposite to California)'], ['Derecho, igual que en California', 'Right side, same as California'], ['De abajo siempre', 'Bottom, always']], older: true }
    ] },
    { id: 'sky', name: ['Estrellas y planetas', 'Stars and planets'], tiers: ['intermediate', 'advanced', 'expert'], qs: [
      { q: ['¿Cuál es la estrella más brillante del cielo nocturno?', 'What is the brightest star of the night sky?'], a: [['Sirio', 'Sirius'], ['Polaris', 'Polaris'], ['Betelgeuse', 'Betelgeuse']] },
      { q: ['¿El Sol es una estrella?', 'Is the Sun a star?'], a: [['Sí, la más cercana a nosotros', 'Yes, the closest one to us'], ['No, es un planeta', 'No, it is a planet'], ['No, es una luna', 'No, it is a moon']] },
      { q: ['¿Qué estrella casi no se mueve y marca el norte?', 'Which star hardly moves and marks north?'], a: [['Polaris', 'Polaris'], ['Sirio', 'Sirius'], ['Vega', 'Vega']] },
      { q: ['¿Por qué titilan las estrellas?', 'Why do stars twinkle?'], a: [['El aire en movimiento desvía su luz', 'Moving air bends their light'], ['Se encienden y apagan', 'They switch on and off'], ['Giran muy rápido', 'They spin very fast']] },
      { q: ['Un año luz es…', 'A light-year is…'], a: [['Una distancia: lo que recorre la luz en un año', 'A distance: how far light travels in a year'], ['Un año muy corto', 'A very short year'], ['El tiempo que dura el día', 'How long a day lasts']] },
      { q: ['¿Cómo distingues un planeta de una estrella a simple vista?', 'How can you tell a planet from a star by eye?'], a: [['Brilla parejo, casi sin titilar, y se mueve entre las estrellas con las semanas', 'It shines steadily, hardly twinkling, and moves among the stars over weeks'], ['Es rojo siempre', 'It is always red'], ['Solo sale de día', 'It only comes out by day']] },
      { q: ['En la escala de magnitudes, ¿qué estrella se ve más brillante?', 'On the magnitude scale, which star looks brighter?'], a: [['Una de magnitud 1', 'A magnitude 1 star'], ['Una de magnitud 3', 'A magnitude 3 star'], ['Se ven igual', 'They look the same']], older: true },
      { q: ['Venus llega a magnitud −4. ¿Eso es…?', 'Venus reaches magnitude −4. That is…'], a: [['Más brillante que cualquier estrella', 'Brighter than any star'], ['Tan débil que no se ve', 'Too faint to see'], ['Igual que Polaris', 'The same as Polaris']], older: true },
      { q: ['La altura de Polaris sobre el horizonte es igual a…', 'Polaris\'s height above the horizon equals…'], a: [['Tu latitud', 'Your latitude'], ['Tu longitud', 'Your longitude'], ['La hora', 'The time']], older: true },
      { q: ['El azimut de un objeto que está justo al este es…', 'The azimuth of something due east is…'], a: [['90°', '90°'], ['0°', '0°'], ['180°', '180°']], older: true },
      { q: ['¿Por qué Sirio se ve más brillante que Deneb, aunque Deneb da mucha más luz?', 'Why does Sirius look brighter than Deneb, although Deneb gives off far more light?'], a: [['Sirio está mucho más cerca', 'Sirius is much closer'], ['Deneb está apagándose', 'Deneb is switching off'], ['Sirio es un planeta', 'Sirius is a planet']], older: true }
    ] },
    { id: 'seasons', name: ['Por qué hay estaciones', 'Why there are seasons'], tiers: ['advanced', 'expert'], qs: [
      { q: ['¿Qué causa las estaciones?', 'What causes the seasons?'], a: [['La inclinación del eje de la Tierra (23,4°)', 'The tilt of Earth\'s axis (23.4°)'], ['Que la Tierra se acerca y se aleja del Sol', 'Earth getting closer to and farther from the Sun'], ['Las nubes', 'Clouds']] },
      { q: ['Cuando es verano en Chile, en California es…', 'When it is summer in Chile, in California it is…'], a: [['Invierno', 'Winter'], ['Verano también', 'Summer too'], ['Primavera', 'Spring']] },
      { q: ['La Tierra está más cerca del Sol a principios de…', 'Earth is closest to the Sun in early…'], a: [['Enero', 'January'], ['Julio', 'July'], ['Abril', 'April']] },
      { q: ['Entonces, ¿por qué enero es invierno en California?', 'Then why is January winter in California?'], a: [['El Sol sube menos y los días son cortos', 'The Sun stays lower and days are short'], ['El Sol se apaga un poco', 'The Sun dims a little'], ['La Tierra gira más lento', 'Earth spins slower']] },
      { q: ['¿Qué día tiene la noche más larga en Santa Clara?', 'Which day has the longest night in Santa Clara?'], a: [['El solsticio de diciembre (21 o 22)', 'The December solstice (21 or 22)'], ['El 21 de junio', 'June 21'], ['El 1 de enero', 'January 1']] },
      { q: ['En los equinoccios (marzo y septiembre), el día y la noche…', 'At the equinoxes (March and September), day and night…'], a: [['Duran casi lo mismo, unas 12 horas', 'Last about the same, around 12 hours'], ['No existen', 'Do not happen'], ['Duran 24 horas', 'Last 24 hours']] },
      { q: ['En verano, al mediodía, el Sol está…', 'In summer, at noon, the Sun is…'], a: [['Más alto en el cielo', 'Higher in the sky'], ['Más bajo en el cielo', 'Lower in the sky'], ['A la misma altura que en invierno', 'At the same height as in winter']] },
      { q: ['Cerca del ecuador, los días duran…', 'Near the equator, days last…'], a: [['Unas 12 horas todo el año', 'About 12 hours all year'], ['24 horas en junio', '24 hours in June'], ['2 horas en diciembre', '2 hours in December']] }
    ] },
    { id: 'chile', name: ['El cielo de Chile', 'The sky of Chile'], tiers: ['intermediate', 'advanced', 'expert'], qs: [
      { q: ['¿Por qué hay tantos telescopios en el norte de Chile?', 'Why are there so many telescopes in northern Chile?'], a: [['Aire seco, cerros altos y cielos despejados y oscuros', 'Dry air, high mountains and clear, dark skies'], ['Porque hace calor', 'Because it is warm'], ['Porque está cerca de la Luna', 'Because it is close to the Moon']] },
      { q: ['¿Hacia dónde apunta la Cruz del Sur?', 'Which way does the Southern Cross point?'], a: [['Al sur', 'South'], ['Al norte', 'North'], ['Al este', 'East']] },
      { q: ['Las Nubes de Magallanes son…', 'The Magellanic Clouds are…'], a: [['Galaxias pequeñas cerca de la nuestra', 'Small galaxies near our own'], ['Nubes de lluvia', 'Rain clouds'], ['Humo de volcanes', 'Volcano smoke']] },
      { q: ['¿Cuál es el sistema de estrellas más cercano al Sol?', 'What is the closest star system to the Sun?'], a: [['Alfa Centauri', 'Alpha Centauri'], ['Sirio', 'Sirius'], ['Las Pléyades', 'The Pleiades']] },
      { q: ['¿Se puede ver la Cruz del Sur desde Santa Clara?', 'Can you see the Southern Cross from Santa Clara?'], a: [['No, está demasiado al sur', 'No, it is too far south'], ['Sí, todas las noches', 'Yes, every night'], ['Solo en Navidad', 'Only at Christmas']] },
      { q: ['ALMA está a una altura de unos…', 'ALMA stands at a height of about…'], a: [['5.000 metros', '5,000 metres'], ['500 metros', '500 metres'], ['50 metros', '50 metres']], older: true },
      { q: ['Los telescopios del VLT se llaman Antu, Kueyen, Melipal y Yepun. Antu significa…', 'The VLT telescopes are called Antu, Kueyen, Melipal and Yepun. Antu means…'], a: [['El Sol', 'The Sun'], ['La Luna', 'The Moon'], ['El mar', 'The sea']], older: true },
      { q: ['La Polaris, ¿se ve desde Santiago?', 'Can Polaris be seen from Santiago?'], a: [['No, está bajo el horizonte norte', 'No, it is below the northern horizon'], ['Sí, alta en el sur', 'Yes, high in the south'], ['Sí, justo arriba', 'Yes, straight overhead']], older: true }
    ] }
  ];

  function constellation(id) { for (var i = 0; i < CONSTELLATIONS.length; i++) if (CONSTELLATIONS[i].id === id) return CONSTELLATIONS[i]; return null; }
  function spot(id) { for (var i = 0; i < SPOT.length; i++) if (SPOT[i].id === id) return SPOT[i]; return null; }
  function deep(id) { for (var i = 0; i < DEEP.length; i++) if (DEEP[i].id === id) return DEEP[i]; return null; }
  function quiz(id) { for (var i = 0; i < QUIZZES.length; i++) if (QUIZZES[i].id === id) return QUIZZES[i]; return null; }
  function observatory(id) { for (var i = 0; i < OBSERVATORIES.length; i++) if (OBSERVATORIES[i].id === id) return OBSERVATORIES[i]; return null; }

  return {
    PLACES: PLACES, STAR_NAMES: STAR_NAMES, DEEP: DEEP, PLANETS: PLANETS, MOON_PHASES: MOON_PHASES,
    CONSTELLATIONS: CONSTELLATIONS, SPOT: SPOT, SHOWERS: SHOWERS, OBSERVATORIES: OBSERVATORIES, WHY_CHILE: WHY_CHILE,
    ANDEAN: ANDEAN, QUIZZES: QUIZZES,
    constellation: constellation, spot: spot, deep: deep, quiz: quiz, observatory: observatory
  };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SkyData;
