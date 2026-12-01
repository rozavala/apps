/* ================================================================
   SEGURO Y LISTO — content (js/seguro-data.js)
   Home safety and first aid for kids 4–12. Every text is a pair
   [Spanish, English]. No DOM.

   Sources (mainstream, US): American Red Cross (first aid, home fire
   safety), ready.gov (earthquakes, home fires, build a kit), the
   National Fire Protection Association (escape plan, smoke alarms,
   stop-drop-roll), the Great ShakeOut / Earthquake Country Alliance
   (Drop, Cover and Hold On), the American Academy of Pediatrics and
   the National Center for Missing & Exploited Children (lost child,
   "check first"). Calm and practical: what to do, and when to get a
   grown-up. Nothing graphic.

   min: the youngest tier that sees an item ('beginner' 4–5,
   'intermediate' 6–8, 'advanced' 9–11, 'expert' 12+).
   pic: a drawing in js/seguro-art.js (SeguroArt.PICS).

   The family's real address and phone numbers are never here: a
   parent types them in the app (behind the PIN) and they are kept in
   the household's synced data (zs_safety_home). The names below are
   invented, for the practice games.
   ================================================================ */

var SeguroData = (function() {
  'use strict';

  var TIERS = ['beginner', 'intermediate', 'advanced', 'expert'];

  // The home screen, in this order. kind: what opens.
  var TOPICS = [
    { id: 'addr',     kind: 'addr',   pic: 'house',    min: 'beginner',
      t: ['Mi dirección', 'My address'], sub: ['Aprende dónde vives', 'Learn where you live'] },
    { id: 'phone',    kind: 'phone',  pic: 'phone',    min: 'beginner',
      t: ['El teléfono de mis papás', 'My parents\' phone'], sub: ['Márcalo de memoria', 'Dial it from memory'] },
    { id: 'when911',  kind: 'lesson', pic: 'n911',     min: 'beginner',
      t: ['¿Cuándo llamar al 911?', 'When to call 911?'], sub: ['Emergencia o no', 'Emergency or not'] },
    { id: 'call',     kind: 'call',   pic: 'callphone', min: 'beginner',
      t: ['Practica el 911', 'Practise 911'], sub: ['Un teléfono de juguete', 'A pretend phone'] },
    { id: 'lost',     kind: 'lesson', pic: 'store',    min: 'beginner',
      t: ['Si me pierdo', 'If I get lost'], sub: ['En una tienda o un parque', 'In a store or a park'] },
    { id: 'rules',    kind: 'lesson', pic: 'shield',   min: 'beginner',
      t: ['Mis reglas de seguridad', 'My safety rules'], sub: ['Primero pregunto', 'I check first'] },
    { id: 'quake',    kind: 'lesson', pic: 'quake',    min: 'beginner',
      t: ['Terremoto', 'Earthquake'], sub: ['Agáchate, cúbrete, sujétate', 'Drop, Cover, Hold On'] },
    { id: 'fire',     kind: 'lesson', pic: 'fire',     min: 'beginner',
      t: ['Seguridad con el fuego', 'Fire safety'], sub: ['Detente, tírate y rueda', 'Stop, drop and roll'] },
    { id: 'firstaid', kind: 'lesson', pic: 'aidkit',   min: 'intermediate',
      t: ['Primeros auxilios', 'First aid'], sub: ['Cortes, nariz, quemaduras', 'Cuts, nosebleeds, burns'] },
    { id: 'kit',      kind: 'lesson', pic: 'backpack', min: 'intermediate',
      t: ['Kit de emergencia', 'Emergency kit'], sub: ['Lo que tenemos listo', 'What we keep ready'] },
    { id: 'drills',   kind: 'drills', pic: 'clipboard', min: 'beginner',
      t: ['Simulacros en familia', 'Family drills'], sub: ['Practicar en casa', 'Practise at home'] }
  ];

  // ── lessons: picture cards to learn, then a few questions ─────────
  // Question types: 'pick' (one answer, a = index), 'sort' (911 or a
  // grown-up), 'order' (tap the steps in order), 'pack' (tap all that
  // belong in the kit).
  var LESSONS = {

    when911: {
      cards: [
        { pic: 'n911', min: 'beginner',
          t: ['El 911 es el número para emergencias. Contesta una persona que manda ayuda: bomberos, ambulancia o policía.',
              '911 is the number for emergencies. A person answers and sends help: firefighters, an ambulance or the police.'],
          little: ['El 911 manda ayuda cuando hay una emergencia.', '911 sends help when there is an emergency.'] },
        { pic: 'helpers', min: 'beginner',
          t: ['Una emergencia es cuando alguien está muy herido o muy enfermo, cuando hay fuego, o cuando alguien está en peligro.',
              'An emergency is when someone is badly hurt or very sick, when there is a fire, or when someone is in danger.'],
          little: ['Emergencia: alguien muy herido, fuego o peligro.', 'Emergency: someone badly hurt, a fire, or danger.'] },
        { pic: 'grownup', min: 'beginner',
          t: ['Si hay un adulto cerca, avísale primero. Si no hay ningún adulto que pueda ayudar, tú puedes llamar.',
              'If a grown-up is near, tell them first. If no grown-up can help, you can call.'] },
        { pic: 'nojoke', min: 'beginner',
          t: ['El 911 nunca es para jugar. Si llamas por error, no cortes: di que fue un error y que estás bien.',
              '911 is never for playing. If you call by mistake, don\'t hang up: say it was a mistake and you are OK.'] }
      ],
      sort: [
        { id: 'smoke',  pic: 'smoke',  call: true,  min: 'beginner',
          t: ['Ves humo o fuego dentro de la casa.', 'You see smoke or fire in the house.'],
          why: ['Sí. Primero sal de la casa, y después llama al 911 desde afuera.', 'Yes. Get out of the house first, then call 911 from outside.'] },
        { id: 'wake',   pic: 'asleep', call: true,  min: 'beginner',
          t: ['Un adulto se cayó y no despierta aunque lo llamas.', 'A grown-up fell down and does not wake up when you call them.'],
          why: ['Sí. Si no hay otro adulto, llama al 911.', 'Yes. If no other grown-up is there, call 911.'] },
        { id: 'knee',   pic: 'knee',   call: false, min: 'beginner',
          t: ['Te raspaste la rodilla.', 'You scraped your knee.'],
          why: ['No es emergencia. Avísale a un adulto: se lava y se pone una curita.', 'Not an emergency. Tell a grown-up: wash it and put on a bandage.'] },
        { id: 'toy',    pic: 'teddy',  call: false, min: 'beginner',
          t: ['No encuentras tu juguete favorito.', 'You can\'t find your favourite toy.'],
          why: ['No es emergencia. Busca otra vez o pídele ayuda a un adulto.', 'Not an emergency. Look again or ask a grown-up to help.'] },
        { id: 'breath', pic: 'breath', call: true,  min: 'beginner',
          t: ['A alguien le cuesta muchísimo respirar.', 'Someone is having a very hard time breathing.'],
          why: ['Sí. No poder respirar es una emergencia.', 'Yes. Not being able to breathe is an emergency.'] },
        { id: 'tv',     pic: 'tv',     call: false, min: 'beginner',
          t: ['La tele no se enciende.', 'The TV won\'t turn on.'],
          why: ['No es emergencia. Se lo puedes contar a un adulto más tarde.', 'Not an emergency. You can tell a grown-up later.'] },
        { id: 'cat',    pic: 'cat',    call: false, min: 'intermediate',
          t: ['Tu gato se subió a un árbol.', 'Your cat climbed up a tree.'],
          why: ['No es emergencia. Avísale a un adulto; casi siempre los gatos bajan solos.', 'Not an emergency. Tell a grown-up; cats almost always come down by themselves.'] },
        { id: 'pool',   pic: 'pool',   call: true,  min: 'intermediate',
          t: ['Alguien en la piscina no puede salir del agua y pide ayuda.', 'Someone in the pool can\'t get out of the water and is calling for help.'],
          why: ['Sí. Grita para que venga un adulto y que alguien llame al 911. No te metas al agua.', 'Yes. Shout for a grown-up and have someone call 911. Don\'t go into the water yourself.'] },
        { id: 'power',  pic: 'power',  call: false, min: 'intermediate',
          t: ['Se cortó la luz, pero todos están bien.', 'The power went out, but everyone is fine.'],
          why: ['No es emergencia. Usa una linterna (no una vela) y avísale a un adulto.', 'Not an emergency. Use a flashlight (not a candle) and tell a grown-up.'] },
        { id: 'joke',   pic: 'nojoke', call: false, min: 'intermediate',
          t: ['Tu amigo dice: «Llamemos al 911 para ver qué pasa».', 'Your friend says: "Let\'s call 911 to see what happens."'],
          why: ['No. Mientras contestan una broma, alguien con una emergencia de verdad tiene que esperar.', 'No. While they answer a joke, someone with a real emergency has to wait.'] },
        { id: 'crash',  pic: 'crash',  call: true,  min: 'advanced',
          t: ['Ves un choque de autos y puede haber personas heridas.', 'You see a car crash and people may be hurt.'],
          why: ['Sí. Quédate lejos de la calle y llama, o pídele a un adulto que llame.', 'Yes. Stay away from the road and call, or ask a grown-up to call.'] },
        { id: 'sting',  pic: 'bee',    call: true,  min: 'advanced',
          t: ['A tu amigo le picó una abeja, se le hincha la cara y le cuesta respirar.', 'A bee stung your friend; their face is swelling and they can\'t breathe well.'],
          why: ['Sí. Una alergia fuerte con problemas para respirar es una emergencia.', 'Yes. A strong allergy with trouble breathing is an emergency.'] },
        { id: 'nose',   pic: 'nose',   call: false, min: 'advanced',
          t: ['Te sangra la nariz.', 'Your nose is bleeding.'],
          why: ['Casi nunca es emergencia: inclínate hacia adelante, aprieta la parte blanda de la nariz y avísale a un adulto.', 'Almost never an emergency: lean forward, pinch the soft part of your nose and tell a grown-up.'] }
      ]
    },

    lost: {
      cards: [
        { pic: 'stop', min: 'beginner',
          t: ['Si no ves a tu papá o a tu mamá, detente y quédate donde estás. Así es más fácil que te encuentren.',
              'If you can\'t see your mum or dad, stop and stay where you are. That makes it easier for them to find you.'],
          little: ['Detente y quédate donde estás.', 'Stop and stay where you are.'] },
        { pic: 'worker', min: 'beginner',
          t: ['Busca a alguien que trabaje ahí: en la caja, o con una credencial con su nombre. O busca a una mamá con niños.',
              'Look for someone who works there: at the checkout, or wearing a name tag. Or find a mum with children.'],
          little: ['Pide ayuda en la caja o a una mamá con niños.', 'Ask at the checkout or ask a mum with children.'] },
        { pic: 'talk', min: 'beginner',
          t: ['Di tu nombre, el nombre de tu papá o tu mamá y su número de teléfono.',
              'Say your name, your mum or dad\'s name and their phone number.'] },
        { pic: 'nodoor', min: 'beginner',
          t: ['Nunca salgas de la tienda ni vayas al estacionamiento a buscarlos. Y no te vayas con nadie: tu papá o tu mamá vendrán a buscarte ahí.',
              'Never leave the store or go to the parking lot to look for them. And don\'t go anywhere with anyone: your parent will come to you there.'] },
        { pic: 'meet', min: 'intermediate',
          t: ['Al llegar a un lugar grande (un parque, un estadio), elijan juntos un punto de encuentro, como la entrada o un letrero grande.',
              'When you arrive somewhere big (a park, a stadium), choose a meeting spot together, like the entrance or a big sign.'] }
      ],
      quiz: [
        { type: 'pick', min: 'beginner', q: ['Estás en el supermercado y no ves a tu mamá. ¿Qué haces primero?', 'You are at the supermarket and can\'t see your mum. What do you do first?'],
          opts: [{ pic: 'stop', t: ['Me detengo y me quedo donde estoy', 'Stop and stay where I am'] },
                 { pic: 'run', t: ['Corro por todos los pasillos', 'Run up and down every aisle'] },
                 { pic: 'car', t: ['Voy al auto a esperarla', 'Go out to the car to wait'] }], a: 0,
          why: ['Quedarte en un lugar hace más fácil que te encuentren.', 'Staying in one place makes it easier to find you.'] },
        { type: 'pick', min: 'beginner', q: ['¿A quién le puedes pedir ayuda?', 'Who can you ask for help?'],
          opts: [{ pic: 'worker', t: ['A alguien en la caja, con su credencial', 'Someone at the checkout with a name tag'] },
                 { pic: 'car', t: ['A alguien en el estacionamiento', 'Someone in the parking lot'] },
                 { pic: 'hide', t: ['A nadie: me escondo', 'Nobody: I hide'] }], a: 0,
          why: ['La gente que trabaja en la tienda sabe cómo ayudar a encontrar a tus papás.', 'People who work at the store know how to help find your parents.'] },
        { type: 'pick', min: 'beginner', q: ['¿Qué le dices a quien te ayuda?', 'What do you tell the person helping you?'],
          opts: [{ pic: 'talk', t: ['Mi nombre y el teléfono de mis papás', 'My name and my parents\' phone number'] },
                 { pic: 'teddy', t: ['Cuál es mi juguete favorito', 'What my favourite toy is'] },
                 { pic: 'shh', t: ['Nada', 'Nothing'] }], a: 0,
          why: ['Con tu nombre y su número pueden llamar a tus papás enseguida.', 'With your name and their number they can call your parents right away.'] },
        { type: 'pick', min: 'intermediate', q: ['Un señor que no conoces te dice: «Ven, sé dónde está tu mamá, vamos afuera». ¿Qué haces?', 'A man you don\'t know says: "Come with me, I know where your mum is, let\'s go outside." What do you do?'],
          opts: [{ pic: 'nodoor', t: ['No voy. Me quedo adentro y le pido ayuda a la caja', 'I don\'t go. I stay inside and ask at the checkout'] },
                 { pic: 'car', t: ['Voy con él', 'Go with him'] }], a: 0,
          why: ['Quédate en la tienda. Tu papá o tu mamá vendrán a buscarte ahí.', 'Stay in the store. Your parent will come to you there.'] }
      ]
    },

    rules: {
      cards: [
        { pic: 'check', min: 'beginner',
          t: ['Primero pregunto: antes de ir a cualquier parte con alguien, o de recibir algo, le pregunto a mi papá o a mi mamá. Aunque sea alguien que conozco.',
              'I check first: before I go anywhere with anyone, or take something, I ask my mum or dad. Even if it is someone I know.'],
          little: ['Antes de ir con alguien, le pregunto a mi papá o a mi mamá.', 'Before I go with anyone, I ask my mum or dad.'] },
        { pic: 'grownup', min: 'beginner',
          t: ['Los adultos que necesitan ayuda se la piden a otros adultos. Si un adulto que no conoces te pide ayuda (buscar un perrito, cargar algo), di «Tengo que preguntarle a mi mamá» y ve con ella.',
              'Grown-ups who need help ask other grown-ups. If a grown-up you don\'t know asks you for help (finding a puppy, carrying something), say "I have to ask my mum first" and go to her.'],
          little: ['Si un adulto que no conoces te pide ayuda, ve con tu papá o tu mamá.', 'If a grown-up you don\'t know asks for help, go to your mum or dad.'] },
        { pic: 'body', min: 'beginner', body: true,
          t: ['Mi cuerpo es mío. Las partes que cubre el traje de baño son privadas. Si algo te hace sentir incómodo, di «¡No!», aléjate y cuéntaselo a tu papá o a tu mamá.',
              'My body belongs to me. The parts a swimsuit covers are private. If something makes you feel uncomfortable, say "No!", move away and tell your mum or dad.'],
          little: ['Mi cuerpo es mío. Si algo me incomoda: digo «¡No!», me alejo y le cuento a mis papás.', 'My body belongs to me. If something feels wrong: I say "No!", move away and tell my parents.'] },
        { pic: 'gift', min: 'beginner',
          t: ['Las sorpresas son buenas: se cuentan pronto, como un regalo de cumpleaños. Un secreto que te hace sentir mal siempre se le cuenta a tus papás. Nunca te vas a meter en problemas por contarlo.',
              'Surprises are fun: they are told soon, like a birthday present. A secret that makes you feel bad is always told to your parents. You will never be in trouble for telling.'] },
        { pic: 'family', min: 'beginner',
          t: ['Tus adultos de confianza son tus papás y otros adultos que ellos elijan contigo, como tus abuelos o tu profesora. Con ellos puedes hablar de todo.',
              'Your trusted grown-ups are your parents and the other grown-ups they choose with you, like your grandparents or your teacher. You can talk to them about anything.'] },
        { pic: 'tablet', min: 'intermediate',
          t: ['Tu dirección y tu teléfono son para quien te ayuda (el 911, un policía, alguien de la tienda si te pierdes). Nunca los escribas en internet ni se los des a alguien que no conoces.',
              'Your address and phone number are for helpers (911, a police officer, a store worker if you are lost). Never type them on the internet or give them to someone you don\'t know.'] }
      ],
      quiz: [
        { type: 'pick', min: 'beginner', q: ['Un vecino te invita a ver sus pollitos nuevos. ¿Qué haces?', 'A neighbour invites you to see his new chicks. What do you do?'],
          opts: [{ pic: 'check', t: ['Primero le pregunto a mi mamá o a mi papá', 'I ask my mum or dad first'] },
                 { pic: 'run', t: ['Voy enseguida', 'I go right away'] }], a: 0,
          why: ['Primero pregunto, siempre. Así tus papás saben dónde estás.', 'Always check first. That way your parents know where you are.'] },
        { type: 'pick', min: 'beginner', q: ['¿Cuál de estos se puede guardar en secreto?', 'Which one is fine to keep quiet about?'],
          opts: [{ pic: 'gift', t: ['El regalo sorpresa para el cumpleaños de papá', 'The surprise present for Dad\'s birthday'] },
                 { pic: 'shh', t: ['Algo que te hace sentir mal', 'Something that makes you feel bad'] }], a: 0,
          why: ['Una sorpresa se cuenta pronto y hace feliz. Lo que te hace sentir mal, se cuenta.', 'A surprise is told soon and makes people happy. Things that make you feel bad, you tell.'] },
        { type: 'pick', min: 'intermediate', q: ['Un juego en la tablet te pide tu dirección. ¿Qué haces?', 'A game on the tablet asks for your address. What do you do?'],
          opts: [{ pic: 'grownup', t: ['No la escribo y le aviso a un adulto', 'I don\'t type it and I tell a grown-up'] },
                 { pic: 'tablet', t: ['La escribo para seguir jugando', 'I type it so I can keep playing'] }], a: 0,
          why: ['Tu dirección es solo para quien te ayuda, nunca para internet.', 'Your address is only for helpers, never for the internet.'] }
      ]
    },

    quake: {
      cards: [
        { pic: 'drop', min: 'beginner',
          t: ['¡Agáchate! Ponte en el suelo, sobre las manos y las rodillas, antes de que el temblor te bote.',
              'Drop! Get down on your hands and knees before the shaking knocks you down.'],
          little: ['¡Agáchate! Manos y rodillas en el suelo.', 'Drop! Hands and knees on the floor.'] },
        { pic: 'cover', min: 'beginner',
          t: ['¡Cúbrete! Métete debajo de una mesa firme. Si no hay mesa, ponte junto a una pared de adentro, lejos de las ventanas, y protege tu cabeza y tu cuello con los brazos.',
              'Cover! Crawl under a sturdy table. If there is no table, get next to an inside wall, away from windows, and cover your head and neck with your arms.'],
          little: ['¡Cúbrete! Debajo de una mesa, y cuida tu cabeza.', 'Cover! Under a table, and protect your head.'] },
        { pic: 'hold', min: 'beginner',
          t: ['¡Sujétate! Agárrate de la pata de la mesa hasta que termine el temblor. Si la mesa se mueve, muévete con ella.',
              'Hold on! Hold on to the table leg until the shaking stops. If the table moves, move with it.'],
          little: ['¡Sujétate! Agárrate fuerte hasta que pare.', 'Hold on! Hold tight until it stops.'] },
        { pic: 'bed', min: 'intermediate',
          t: ['Si estás en la cama, quédate ahí y cúbrete la cabeza con la almohada.',
              'If you are in bed, stay there and cover your head with your pillow.'] },
        { pic: 'window', min: 'intermediate',
          t: ['Durante el temblor no corras afuera y aléjate de las ventanas y de los muebles altos que se pueden caer. Pararse en la puerta no es más seguro.',
              'During the shaking, don\'t run outside, and stay away from windows and tall furniture that could fall. Standing in a doorway is not safer.'] },
        { pic: 'outside', min: 'intermediate',
          t: ['Si estás afuera, aléjate de edificios, árboles y cables, y agáchate en un lugar despejado.',
              'If you are outside, move away from buildings, trees and power lines, and drop in a clear spot.'] },
        { pic: 'shoes', min: 'intermediate',
          t: ['Cuando pare, escucha a tu adulto. Ponte zapatos por si hay vidrios rotos. Puede volver a temblar (réplicas): si pasa, agáchate, cúbrete y sujétate otra vez.',
              'When it stops, listen to your grown-up. Put on shoes in case there is broken glass. It may shake again (aftershocks): if it does, Drop, Cover and Hold On again.'] },
        { pic: 'bay', min: 'advanced',
          t: ['En el Área de la Bahía hay fallas como la de San Andrés y la de Hayward, y tiembla seguido; casi siempre son temblores pequeños. El de 1906 en San Francisco y el de Loma Prieta en 1989 fueron grandes. Por eso las casas y los colegios se construyen fuertes, y todos practicamos.',
              'The Bay Area has faults like the San Andreas and the Hayward Fault, and small earthquakes happen often. The 1906 San Francisco earthquake and the 1989 Loma Prieta earthquake were big ones. That is why homes and schools are built strong, and why everyone practises.'] },
        { pic: 'calendar', min: 'advanced',
          t: ['Cada año, el tercer jueves de octubre, millones de personas practican juntas en el Gran ShakeOut.',
              'Every year, on the third Thursday of October, millions of people practise together in the Great ShakeOut.'] }
      ],
      quiz: [
        { type: 'order', min: 'beginner', q: ['Pon los pasos en orden.', 'Put the steps in order.'],
          steps: [{ pic: 'drop', t: ['Agáchate', 'Drop'] }, { pic: 'cover', t: ['Cúbrete', 'Cover'] }, { pic: 'hold', t: ['Sujétate', 'Hold on'] }],
          why: ['¡Agáchate, cúbrete y sujétate!', 'Drop, Cover and Hold On!'] },
        { type: 'pick', min: 'beginner', q: ['Empieza a temblar en la cocina. ¿Dónde te cubres?', 'The shaking starts in the kitchen. Where do you take cover?'],
          opts: [{ pic: 'cover', t: ['Debajo de la mesa firme', 'Under the sturdy table'] },
                 { pic: 'window', t: ['Junto a la ventana', 'By the window'] },
                 { pic: 'shelf', t: ['Junto al estante alto', 'Next to the tall shelf'] }], a: 0,
          why: ['La mesa te protege de lo que se puede caer. Las ventanas y los estantes altos, no.', 'The table protects you from falling things. Windows and tall shelves don\'t.'] },
        { type: 'pick', min: 'intermediate', q: ['Tiembla de noche y estás en la cama. ¿Qué haces?', 'It shakes at night and you are in bed. What do you do?'],
          opts: [{ pic: 'bed', t: ['Me quedo en la cama y me cubro con la almohada', 'Stay in bed and cover my head with the pillow'] },
                 { pic: 'run', t: ['Corro a la pieza de mis papás', 'Run to my parents\' room'] }], a: 0,
          why: ['Caminar mientras tiembla es peligroso; la almohada protege tu cabeza.', 'Walking while it shakes is dangerous; the pillow protects your head.'] },
        { type: 'pick', min: 'intermediate', q: ['¿Correr afuera mientras tiembla es buena idea?', 'Is running outside while it shakes a good idea?'],
          opts: [{ pic: 'hold', t: ['No: me quedo, me agacho, me cubro y me sujeto', 'No: I stay, Drop, Cover and Hold On'] },
                 { pic: 'run', t: ['Sí, siempre', 'Yes, always'] }], a: 0,
          why: ['Al correr te puedes caer o te puede caer algo encima.', 'Running, you can fall or something can fall on you.'] },
        { type: 'pick', min: 'advanced', q: ['Ya paró de temblar. ¿Qué te pones antes de caminar por la casa?', 'The shaking has stopped. What do you put on before walking around the house?'],
          opts: [{ pic: 'shoes', t: ['Zapatos', 'Shoes'] }, { pic: 'hat', t: ['Un gorro', 'A hat'] }, { pic: 'gloves', t: ['Guantes de lana', 'Wool gloves'] }], a: 0,
          why: ['Puede haber vidrios rotos en el suelo.', 'There may be broken glass on the floor.'] }
      ]
    },

    fire: {
      cards: [
        { pic: 'sdr', min: 'beginner',
          t: ['Si se te prende la ropa: ¡Detente! ¡Tírate al suelo! Tápate la cara con las manos y ¡rueda! hasta que se apague.',
              'If your clothes catch fire: Stop! Drop to the ground! Cover your face with your hands and Roll! until the fire is out.'],
          little: ['Si se te prende la ropa: detente, tírate y rueda.', 'If your clothes catch fire: stop, drop and roll.'] },
        { pic: 'alarm', min: 'beginner',
          t: ['Cuando suena la alarma de humo: sal de la casa y quédate afuera.', 'When the smoke alarm beeps: get out of the house and stay out.'] },
        { pic: 'crawl', min: 'beginner',
          t: ['Si hay humo, agáchate y gatea: abajo el aire está más limpio.', 'If there is smoke, get low and crawl: the air is cleaner down low.'] },
        { pic: 'tree', min: 'beginner',
          t: ['Vayan al punto de encuentro de la familia, afuera, y quédense ahí. Nunca vuelvas a entrar, ni por un juguete ni por una mascota: díselo a los bomberos.',
              'Go to the family meeting place outside and stay there. Never go back inside, not for a toy and not for a pet: tell the firefighters.'] },
        { pic: 'firefighter', min: 'beginner',
          t: ['Los bomberos vienen a ayudar. Con su equipo se ven distintos, pero no te escondas de ellos.',
              'Firefighters come to help. In their gear they look different, but don\'t hide from them.'] },
        { pic: 'matches', min: 'beginner',
          t: ['Los fósforos y encendedores son herramientas de adultos. Si encuentras uno, no lo toques y avísale a un adulto.',
              'Matches and lighters are tools for grown-ups. If you find one, don\'t touch it and tell a grown-up.'] },
        { pic: 'twoways', min: 'intermediate',
          t: ['Cada pieza tiene dos salidas: la puerta y otra, como una ventana. Conoce las dos.',
              'Every room has two ways out: the door and another one, like a window. Know both.'] },
        { pic: 'door', min: 'intermediate',
          t: ['Antes de abrir una puerta, tócala con el dorso de la mano. Si está caliente, no la abras: usa tu otra salida. Cierra las puertas al salir.',
              'Before opening a door, touch it with the back of your hand. If it is hot, don\'t open it: use your other way out. Close doors behind you.'] },
        { pic: 'n911', min: 'intermediate',
          t: ['Llama al 911 cuando ya estés afuera, o desde la casa de un vecino.', 'Call 911 once you are outside, or from a neighbour\'s house.'] },
        { pic: 'alarm', min: 'advanced',
          t: ['Los adultos prueban las alarmas de humo una vez al mes. Las familias practican su plan de escape dos veces al año.',
              'Grown-ups test the smoke alarms once a month. Families practise their escape plan twice a year.'] }
      ],
      quiz: [
        { type: 'order', min: 'beginner', q: ['Se te prendió la ropa. Pon los pasos en orden.', 'Your clothes caught fire. Put the steps in order.'],
          steps: [{ pic: 'stop', t: ['Detente', 'Stop'] }, { pic: 'dropflat', t: ['Tírate al suelo', 'Drop'] }, { pic: 'roll', t: ['Rueda', 'Roll'] }],
          why: ['¡Detente, tírate y rueda! Correr hace que el fuego crezca.', 'Stop, drop and roll! Running makes the fire bigger.'] },
        { type: 'pick', min: 'beginner', q: ['Suena la alarma de humo. ¿Qué haces?', 'The smoke alarm beeps. What do you do?'],
          opts: [{ pic: 'tree', t: ['Salgo y voy al punto de encuentro', 'Get out and go to the meeting place'] },
                 { pic: 'hide', t: ['Me escondo debajo de la cama', 'Hide under the bed'] },
                 { pic: 'teddy', t: ['Busco mis juguetes', 'Look for my toys'] }], a: 0,
          why: ['Sal y quédate afuera. Los juguetes se pueden reemplazar; tú no.', 'Get out and stay out. Toys can be replaced; you can\'t.'] },
        { type: 'pick', min: 'beginner', q: ['Hay humo en el pasillo. ¿Cómo avanzas?', 'There is smoke in the hallway. How do you move?'],
          opts: [{ pic: 'crawl', t: ['Agachado, gateando', 'Low, crawling'] }, { pic: 'run', t: ['De pie, corriendo', 'Standing, running'] }], a: 0,
          why: ['El humo sube; abajo el aire está más limpio.', 'Smoke rises; the air is cleaner down low.'] },
        { type: 'pick', min: 'intermediate', q: ['La puerta de tu pieza está caliente. ¿Qué haces?', 'Your bedroom door is hot. What do you do?'],
          opts: [{ pic: 'twoways', t: ['No la abro: uso mi otra salida', 'Don\'t open it: use my other way out'] },
                 { pic: 'door', t: ['La abro rápido', 'Open it quickly'] }], a: 0,
          why: ['Una puerta caliente quiere decir que hay fuego al otro lado.', 'A hot door means there may be fire on the other side.'] },
        { type: 'pick', min: 'intermediate', q: ['Ya estás afuera y te acuerdas de tu juguete favorito. ¿Qué haces?', 'You are outside and you remember your favourite toy. What do you do?'],
          opts: [{ pic: 'tree', t: ['Me quedo afuera', 'Stay outside'] }, { pic: 'door', t: ['Entro rápido a buscarlo', 'Run back in for it'] }], a: 0,
          why: ['Una vez afuera, siempre afuera.', 'Once you are out, stay out.'] }
      ]
    },

    firstaid: {
      cards: [
        { pic: 'wash', min: 'intermediate',
          t: ['Antes de curar, lávate las manos. Y siempre avísale a un adulto.', 'Before helping, wash your hands. And always tell a grown-up.'] },
        { pic: 'bandage', min: 'intermediate',
          t: ['Corte o raspón pequeño: aprieta con un paño limpio hasta que deje de sangrar, enjuaga con agua limpia y pon una curita.',
              'Small cut or scrape: press with a clean cloth until it stops bleeding, rinse with clean water and put on a bandage.'] },
        { pic: 'nose', min: 'intermediate',
          t: ['Sangre de nariz: siéntate, inclínate hacia adelante y aprieta la parte blanda de la nariz unos 10 minutos. Respira por la boca. No eches la cabeza hacia atrás.',
              'Nosebleed: sit down, lean forward and pinch the soft part of your nose for about 10 minutes. Breathe through your mouth. Don\'t tip your head back.'] },
        { pic: 'tap', min: 'intermediate',
          t: ['Quemadura pequeña: pon la parte quemada bajo agua fría (no helada) que corra, por lo menos 10 minutos. Nada de hielo, mantequilla ni cremas. Después tápala suelta con una gasa limpia.',
              'Small burn: hold it under cool (not icy) running water for at least 10 minutes. No ice, butter or creams. Then cover it loosely with a clean bandage.'] },
        { pic: 'icepack', min: 'intermediate',
          t: ['Golpe o moretón: pon frío envuelto en un paño (nunca hielo directo en la piel). Un golpe en la cabeza siempre se le cuenta a un adulto.',
              'Bump or bruise: use something cold wrapped in a cloth (never ice straight on the skin). Always tell a grown-up about a bump on the head.'] },
        { pic: 'bee', min: 'advanced',
          t: ['Picadura de abeja: aléjate con calma, saca el aguijón raspando con una uña o una tarjeta, lava y pon frío. Si la cara se hincha o cuesta respirar, es una emergencia: 911.',
              'Bee sting: walk away calmly, scrape the stinger out with a fingernail or a card, wash it and put something cold on it. If the face swells or breathing is hard, it is an emergency: 911.'] },
        { pic: 'grownup', min: 'intermediate',
          t: ['Busca a un adulto enseguida si: la sangre no para después de apretar 10 minutos, la quemadura es grande o está en la cara o las manos, o alguien está muy mareado o no despierta.',
              'Get a grown-up right away if: the bleeding does not stop after pressing for 10 minutes, a burn is big or on the face or hands, or someone is very dizzy or won\'t wake up.'] }
      ],
      quiz: [
        { type: 'order', min: 'intermediate', q: ['Te cortaste un poco el dedo. Pon los pasos en orden.', 'You cut your finger a little. Put the steps in order.'],
          steps: [{ pic: 'press', t: ['Apretar con un paño limpio', 'Press with a clean cloth'] }, { pic: 'rinse', t: ['Enjuagar con agua', 'Rinse with water'] }, { pic: 'bandage', t: ['Poner una curita', 'Put on a bandage'] }],
          why: ['Primero que pare la sangre, después limpiar y tapar.', 'First stop the bleeding, then clean it and cover it.'] },
        { type: 'pick', min: 'intermediate', q: ['Te sangra la nariz. ¿Qué haces?', 'Your nose is bleeding. What do you do?'],
          opts: [{ pic: 'nose', t: ['Me inclino hacia adelante y aprieto la nariz', 'Lean forward and pinch my nose'] },
                 { pic: 'tipback', t: ['Echo la cabeza hacia atrás', 'Tip my head back'] }], a: 0,
          why: ['Hacia adelante, para que la sangre no baje por la garganta.', 'Forward, so the blood doesn\'t run down your throat.'] },
        { type: 'pick', min: 'intermediate', q: ['Te quemaste un poco con la olla. ¿Qué pones?', 'You touched a hot pot and got a small burn. What do you use?'],
          opts: [{ pic: 'tap', t: ['Agua fría que corre', 'Cool running water'] }, { pic: 'ice', t: ['Un cubo de hielo', 'An ice cube'] }, { pic: 'butter', t: ['Mantequilla', 'Butter'] }], a: 0,
          why: ['Agua fría, por lo menos 10 minutos. El hielo y la mantequilla hacen daño a la piel.', 'Cool water for at least 10 minutes. Ice and butter hurt the skin.'] },
        { type: 'pick', min: 'intermediate', q: ['¿Qué haces antes de curar a alguien?', 'What do you do before helping someone with a cut?'],
          opts: [{ pic: 'wash', t: ['Me lavo las manos y aviso a un adulto', 'Wash my hands and tell a grown-up'] }, { pic: 'tv', t: ['Nada, empiezo al tiro', 'Nothing, start right away'] }], a: 0,
          why: ['Manos limpias, y un adulto que sepa lo que pasó.', 'Clean hands, and a grown-up who knows what happened.'] },
        { type: 'pick', min: 'advanced', q: ['Apretaste un corte 10 minutos y sigue sangrando mucho. ¿Qué haces?', 'You pressed a cut for 10 minutes and it is still bleeding a lot. What do you do?'],
          opts: [{ pic: 'grownup', t: ['Sigo apretando y busco a un adulto enseguida', 'Keep pressing and get a grown-up right away'] },
                 { pic: 'bandage', t: ['Le pongo una curita y sigo jugando', 'Put on a bandage and keep playing'] }], a: 0,
          why: ['Si no para, necesita ayuda de un adulto (o del 911).', 'If it won\'t stop, it needs a grown-up\'s help (or 911).'] }
      ]
    },

    kit: {
      cards: [
        { pic: 'backpack', min: 'intermediate',
          t: ['Después de un terremoto grande, puede que no haya luz, agua ni tiendas abiertas por varios días. Un kit de emergencia tiene lo que la familia necesita mientras tanto.',
              'After a big earthquake there may be no power, no water and no open stores for several days. An emergency kit has what the family needs in the meantime.'] },
        { pic: 'water', min: 'intermediate',
          t: ['Lo más importante es el agua: un galón (casi 4 litros) por persona por día, para varios días.',
              'The most important thing is water: one gallon (almost 4 litres) per person per day, for several days.'] },
        { pic: 'flashlight', min: 'intermediate',
          t: ['Una linterna con pilas es mejor que una vela: no puede causar un incendio.', 'A flashlight with batteries is better than a candle: it can\'t start a fire.'] },
        { pic: 'whistle', min: 'advanced',
          t: ['Un silbato sirve para pedir ayuda: se oye lejos y no te cansa la voz.', 'A whistle is for calling for help: it is heard far away and doesn\'t tire your voice.'] }
      ],
      quiz: [
        { type: 'pack', min: 'intermediate', q: ['Arma el kit: toca todo lo que va adentro.', 'Pack the kit: tap everything that goes in.'],
          why: ['¡Listo! Eso es lo que necesita una familia por unos días.', 'Done! That is what a family needs for a few days.'] },
        { type: 'pick', min: 'intermediate', q: ['Se cortó la luz en la noche. ¿Qué es más seguro?', 'The power is out at night. What is safest?'],
          opts: [{ pic: 'flashlight', t: ['Una linterna', 'A flashlight'] }, { pic: 'candle', t: ['Una vela', 'A candle'] }], a: 0,
          why: ['La linterna no puede causar un incendio.', 'A flashlight can\'t start a fire.'] },
        { type: 'pick', min: 'advanced', q: ['¿Cuánta agua por persona por día?', 'How much water per person per day?'],
          opts: [{ pic: 'water', t: ['Un galón (casi 4 litros)', 'One gallon (almost 4 litres)'] }, { pic: 'cup', t: ['Un vaso', 'One cup'] }], a: 0,
          why: ['Un galón al día: para tomar y para lavarse un poco.', 'A gallon a day: for drinking and a little washing.'] }
      ]
    }
  };

  // What goes in a home emergency kit (ready.gov "Build a Kit").
  // The kid checks these at home with a grown-up.
  var KIT = [
    { id: 'water',      pic: 'water',      t: ['Agua', 'Water'] },
    { id: 'food',       pic: 'cans',       t: ['Comida en lata o en caja', 'Food in cans or boxes'] },
    { id: 'opener',     pic: 'opener',     t: ['Abrelatas manual', 'Manual can opener'] },
    { id: 'flashlight', pic: 'flashlight', t: ['Linterna', 'Flashlight'] },
    { id: 'batteries',  pic: 'batteries',  t: ['Pilas de repuesto', 'Spare batteries'] },
    { id: 'radio',      pic: 'radio',      t: ['Radio a pilas o a manivela', 'Battery or hand-crank radio'] },
    { id: 'firstaid',   pic: 'aidkit',     t: ['Botiquín', 'First aid kit'] },
    { id: 'whistle',    pic: 'whistle',    t: ['Silbato', 'Whistle'] },
    { id: 'meds',       pic: 'meds',       t: ['Remedios de la familia', 'Family medicines'] },
    { id: 'charger',    pic: 'charger',    t: ['Batería para el teléfono', 'Phone battery pack'] },
    { id: 'blanket',    pic: 'blanket',    t: ['Frazada y ropa abrigada', 'Blanket and warm clothes'] },
    { id: 'shoes',      pic: 'shoes',      t: ['Zapatos firmes', 'Sturdy shoes'] }
  ];
  // Things that do not belong in the kit (the packing game).
  var KIT_NOT = [
    { id: 'tv',      pic: 'tv',      t: ['Televisor', 'Television'], why: ['Sin luz no funciona.', 'It won\'t work without power.'] },
    { id: 'icecream', pic: 'icecream', t: ['Helado', 'Ice cream'], why: ['Se derrite: la comida del kit no necesita refrigerador.', 'It melts: kit food needs no fridge.'] },
    { id: 'candle',  pic: 'candle',  t: ['Vela', 'Candle'], why: ['Una vela puede causar un incendio; mejor una linterna.', 'A candle can start a fire; a flashlight is better.'] },
    { id: 'skate',   pic: 'skate',   t: ['Patineta', 'Skateboard'], why: ['Es divertida, pero no ayuda en una emergencia.', 'It is fun, but it doesn\'t help in an emergency.'] }
  ];

  // Family drills, done at home and checked by a parent.
  var DRILLS = [
    { id: 'quake', pic: 'quake', t: ['Simulacro de terremoto', 'Earthquake drill'],
      steps: [
        { pic: 'drop',  t: ['¡Agáchate!', 'Drop!'] },
        { pic: 'cover', t: ['¡Cúbrete!', 'Cover!'] },
        { pic: 'hold',  t: ['¡Sujétate! Cuenta hasta que pare.', 'Hold on! Count until it stops.'], hold: 60 },
        { pic: 'shoes', t: ['Paró. Mira a tu alrededor y escucha a tu adulto.', 'It stopped. Look around and listen to your grown-up.'] }
      ],
      tip: ['Practiquen en distintas piezas: ¿dónde está la mesa firme en cada una?', 'Practise in different rooms: where is the sturdy table in each one?'] },
    { id: 'fire', pic: 'fire', t: ['Simulacro de incendio', 'Fire drill'],
      steps: [
        { pic: 'alarm',   t: ['Suena la alarma de humo.', 'The smoke alarm beeps.'], beep: true },
        { pic: 'crawl',   t: ['Agáchate y sal por tu salida.', 'Get low and go to your way out.'] },
        { pic: 'twoways', t: ['Ahora prueben la segunda salida.', 'Now try the second way out.'] },
        { pic: 'tree',    t: ['Vayan al punto de encuentro y cuenten a todos.', 'Go to the meeting place and count everyone.'], meet: true }
      ],
      tip: ['Las familias practican el plan de escape dos veces al año.', 'Families practise their escape plan twice a year.'] }
  ];

  // The pretend 911 call: what the helper on the phone asks.
  var CALL = {
    hello: ['911, ¿cuál es su emergencia?', '911, what is your emergency?'],
    where: ['¿Cuál es la dirección?', 'What is the address?'],
    name: ['¿Cómo te llamas?', 'What is your name?'],
    stay: ['La ayuda va en camino. ¿Te quedas en el teléfono conmigo?', 'Help is on the way. Will you stay on the phone with me?'],
    bye: ['Lo hiciste muy bien. Ya puedes cortar.', 'You did very well. You can hang up now.'],
    stayYes: ['Me quedo en el teléfono', 'I stay on the phone'],
    stayNo: ['Corto ahora', 'I hang up now'],
    banner: ['Teléfono de práctica: no llama a nadie.', 'Pretend phone: it never calls anyone.']
  };

  // Invented names and streets for the practice choices, and Bay Area
  // cities (the wrong answers in "which city do you live in?").
  var FAKE_NAMES = ['Tomás', 'Lucía', 'Mateo', 'Sofía', 'Benjamín', 'Martina', 'Joaquín', 'Isidora'];
  var FAKE_STREETS = ['Maple Street', 'Cedar Lane', 'Lighthouse Road', 'Willow Avenue', 'Sunflower Court',
    'Harbor Drive', 'Juniper Way', 'Pinecone Place', 'Bluebird Lane', 'Meadow Avenue'];
  var CITIES = ['San Jose', 'Santa Clara', 'Sunnyvale', 'Mountain View', 'Palo Alto', 'Cupertino', 'Milpitas',
    'Fremont', 'Oakland', 'San Francisco', 'San Mateo', 'Redwood City', 'Los Gatos', 'Campbell', 'Berkeley'];
  // The 911 game uses this when a parent has not set the real address.
  var PRETEND_HOME = { number: '1450', street: 'Practice Street', unit: '', city: 'Lighthouse City', state: 'CA', zip: '' };

  function tierIndex(t) { var i = TIERS.indexOf(t); return i < 0 ? 1 : i; }
  function forTier(list, tier) { var n = tierIndex(tier); return (list || []).filter(function(x) { return tierIndex(x.min || 'beginner') <= n; }); }
  function topic(id) { for (var i = 0; i < TOPICS.length; i++) if (TOPICS[i].id === id) return TOPICS[i]; return null; }
  function drill(id) { for (var i = 0; i < DRILLS.length; i++) if (DRILLS[i].id === id) return DRILLS[i]; return null; }

  return {
    TIERS: TIERS, TOPICS: TOPICS, LESSONS: LESSONS, KIT: KIT, KIT_NOT: KIT_NOT, DRILLS: DRILLS, CALL: CALL,
    FAKE_NAMES: FAKE_NAMES, FAKE_STREETS: FAKE_STREETS, CITIES: CITIES, PRETEND_HOME: PRETEND_HOME,
    tierIndex: tierIndex, forTier: forTier, topic: topic, drill: drill
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = SeguroData;
