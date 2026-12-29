// The strange stuff: black holes, neutron stars, pulsars, magnetars, nebulae and other oddities.
// deg() positions are J2000, from NASA/IPAC NED and Hipparcos; pulsars also encode them in their names.
// spot: 'yes' a small telescope shows it, 'near' something right beside it is visible, 'no' only its place.
(function (SG) {
  'use strict';
  const D = (id, name, deep, raDeg, dec, o) => ({ id, name, deep, ra: raDeg / 15, dec, kind: 'hidden', gear: 'scope', level: 3, prio: 4, field: 60, spot: 'no', ...o });
  const HOLE = 'Black hole', NS = 'Neutron star', PSR = 'Pulsar', MAG = 'Magnetar', NEB = 'Nebula', ODD = 'Strange place';
  SG.DEEP = [
    // ---------- black holes ----------
    D('cygx1', 'Cygnus X-1', 'hole', 299.5903, 35.2016, { label: HOLE, mag: 8.8, spot: 'near', level: 2, prio: 6, star: '#cfe0ff', art: { warm: 0.1 }, tag: 'The first black hole anyone was sure about', spotText: 'You can see the star it is eating',
      see: 'You will see a perfectly normal faint blue star, less than a finger’s width from Eta Cygni in the Swan’s neck. But something invisible is circling it every five and a half days: a black hole 21 times as heavy as the Sun, pulling gas off it.',
      kid: 'Stephen Hawking made a bet that this was not a black hole. He lost, and was happy about it.', dist: '7,200 light years' }),
    D('sgra', 'Sagittarius A*', 'hole', 266.4168, -29.0078, { label: HOLE, alt: 'the heart of our galaxy', art: { warm: 0.8 }, tag: 'The monster in the middle of the Milky Way',
      see: 'Nothing at all: thick dust is in the way. But point the telescope here and you are looking straight at the centre of our galaxy, and at a black hole as heavy as 4 million suns.',
      kid: 'Our Sun, and you with it, takes about 230 million years to go around it once. Last time, dinosaurs were just getting started.', dist: '27,000 light years' }),
    D('m87', 'M87 and its giant black hole', 'hole', 187.7059, 12.3911, { label: HOLE, kind: 'galaxy', alt: 'M87*, in Virgo', mag: 8.6, size: 7, spot: 'yes', level: 3, prio: 5, field: 24, art: { warm: 0.9, jets: 1 }, tag: 'The first black hole ever photographed', spotText: 'You can spot its galaxy',
      see: 'A small, round, faint smudge. That is a galaxy of trillions of stars. In the middle sits a black hole of 6.5 billion suns, the famous orange doughnut from the 2019 photo.',
      kid: 'Its shadow is bigger than our whole solar system. It also shoots out a beam thousands of light years long.', dist: '55 million light years' }),
    D('v404', 'V404 Cygni', 'hole', 306.0159, 33.8673, { label: HOLE, art: { warm: 0.4 }, tag: 'A black hole with a temper',
      see: 'Too faint for a small telescope. Most of the time it sleeps, but in 2015 it woke up for two weeks and flashed like mad.',
      kid: 'When it wakes up, it burps out light because it eats too fast.', dist: '7,800 light years' }),
    D('gaiabh1', 'Gaia BH1', 'hole', 262.1712, -0.5811, { label: HOLE, art: { disc: 0 }, tag: 'The closest black hole we know of',
      see: 'Nothing to see, and that is the point. It is not eating anything, so it is completely dark. It was only found in 2022, because a star wobbles around it.',
      kid: 'The picture shows how it bends the starlight behind it, like a magic magnifying glass.', dist: '1,560 light years, which is next door' }),
    D('v616', 'V616 Monocerotis', 'hole', 95.6856, -0.3456, { label: HOLE, art: { warm: 0.6 }, tag: 'A winter black hole, close to Orion',
      see: 'Too faint to see. It hides to the left of Orion and slowly nibbles at a small orange star.',
      kid: 'In 1975 it flared up, and for a while it was the brightest thing in the X-ray sky.', dist: 'About 3,500 light years' }),
    D('ton618', 'TON 618', 'hole', 187.1040, 31.4771, { label: HOLE, alt: 'a quasar', art: { warm: 0, jets: 1 }, tag: 'One of the heaviest black holes known',
      see: 'Far too faint for a small telescope. But this is the place: a black hole of tens of billions of suns, blazing because so much is falling in.',
      kid: 'If it replaced our Sun, it would be far bigger than the path of every planet put together.', dist: 'Its light travelled for over 10 billion years' }),
    D('3c273', '3C 273', 'hole', 187.2779, 2.0524, { label: HOLE, alt: 'the brightest quasar', art: { warm: 0.05, jets: 1 }, tag: 'The furthest thing a backyard astronomer can catch',
      see: 'Just out of reach of a small telescope, but a bigger one (20 cm) shows it as a tiny blue-ish star. It is really a feeding black hole in a far galaxy.',
      kid: 'This light left before there were any animals on Earth.', dist: 'About 2.4 billion light years' }),

    // ---------- neutron stars and pulsars ----------
    D('crabpsr', 'The Crab Pulsar', 'pulsar', 83.6331, 22.0145, { label: PSR, hz: 29.6, spot: 'near', prio: 5, art: { nebula: 1 }, tag: 'Thirty flashes a second, inside the Crab Nebula', spotText: 'You can spot the cloud around it',
      see: 'The pulsar itself is too faint, but the cloud it lights up is visible as a pale smudge: the Crab Nebula. All that glow is powered by a spinning ball no wider than a city.',
      kid: 'One spoonful of it would weigh as much as a mountain. Tap the button and hear how fast it spins.', dist: '6,500 light years' }),
    D('geminga', 'Geminga', 'pulsar', 98.4790, 17.7730, { label: PSR, hz: 4.2176, tag: 'The one that “is not there”', see: 'Invisible in any small telescope. For twenty years nobody knew what was sending gamma rays from this empty spot by the Twins’ feet.',
      kid: 'In the dialect of Milan, “gh’è minga” means “it is not there”. Astronomers do like a joke.', dist: 'About 800 light years' }),
    D('lgm', 'PSR B1919+21', 'pulsar', 290.4367, 21.8840, { label: PSR, alt: '“Little Green Men”', hz: 0.7478, tag: 'The very first pulsar, found in 1967', see: 'Nothing to see, but the spot is easy to point at: it is just above the Coathanger.',
      kid: 'Jocelyn Bell Burnell was a student when she found it. The ticking was so regular that they jokingly named it LGM-1, for Little Green Men.', dist: 'Roughly 1,000 light years' }),
    D('b0329', 'PSR B0329+54', 'pulsar', 53.2473, 54.5787, { label: PSR, hz: 1.3995, tag: 'The strongest pulsar in the northern sky', see: 'Invisible to the eye, but radio amateurs with a home-made dish have heard this one.',
      kid: 'It beats a bit faster than your heart. Put a hand on your chest and compare!', dist: 'A few thousand light years' }),
    D('b1937', 'PSR B1937+21', 'pulsar', 294.9107, 21.5831, { label: PSR, hz: 641.93, tag: '642 turns every second', see: 'Nothing visible. It keeps time almost as well as an atomic clock.',
      kid: 'It spins so fast that the ticks melt into a musical note. Have a listen.', dist: 'Roughly 10,000 light years' }),
    D('ter5ad', 'PSR J1748-2446ad', 'pulsar', 267.0200, -24.7790, { label: PSR, hz: 716.36, tag: 'The fastest-spinning star we know', see: 'Hidden inside a crowded ball of stars called Terzan 5, behind a lot of dust.',
      kid: 'Its surface races around at nearly a quarter of the speed of light. A blender is slow next to it.', dist: 'About 18,000 light years' }),
    D('b1257', 'PSR B1257+12', 'pulsar', 195.0149, 12.6824, { label: PSR, hz: 160.8, art: { planets: [[25.3, 0.5], [66.5, 1.1], [98.2, 1.1]] }, tag: 'A dead star with three planets', see: 'Nothing visible. In 1992 this is where the first planets outside our solar system were confirmed.',
      kid: 'The planets are called Draugr, Poltergeist and Phobetor: two ghosts and a nightmare.', dist: 'About 2,300 light years' }),
    D('hulse', 'The Hulse-Taylor pair', 'merger', 288.8667, 16.1076, { label: NS, alt: 'PSR B1913+16', hz: 16.94, art: { merge: 0 }, tag: 'Two dead stars, slowly spiralling together', see: 'Nothing visible. Two neutron stars race around each other in under eight hours, and get about a centimetre closer every day.',
      kid: 'They make ripples in space itself, just as Einstein said they would. They will crash in about 300 million years.', dist: 'About 21,000 light years' }),
    D('vela', 'The Vela Pulsar', 'pulsar', 128.8360, -45.1760, { label: PSR, hz: 11.19, tag: 'A whirling stub of a star in the southern sky', see: 'Not visible in a small telescope. It is what is left of a star that exploded about 11,000 years ago.',
      kid: 'Now and then it suddenly spins a tiny bit faster, as if someone gave it a push. Nobody knows exactly why.', dist: 'About 950 light years' }),
    D('rxj1856', 'RX J1856.5-3754', 'neutron', 284.1486, -37.9102, { label: NS, tag: 'A lonely neutron star, close to us', see: 'Extremely faint even for the biggest telescopes. It drifts through space by itself, still glowing hot.',
      kid: 'It is heavier than the Sun, but you could cycle around it in an afternoon.', dist: 'About 400 light years' }),
    D('scox1', 'Scorpius X-1', 'feeding', 244.9794, -15.6403, { label: NS, tag: 'The brightest X-ray “star” in the sky', see: 'A very faint dot, too dim for a small telescope. A neutron star here is swallowing its neighbour, and shines in X-rays.',
      kid: 'If you had X-ray eyes, this would be the brightest star of the night.', dist: '9,000 light years' }),
    D('gw170817', 'The golden crash', 'merger', 197.4488, -23.3840, { label: NS, alt: 'GW170817, in the galaxy NGC 4993', art: { merge: 1 }, tag: 'Where two neutron stars collided', see: 'The galaxy is just too faint for a small telescope. In August 2017 detectors felt the ripples in space from this crash, and telescopes then saw the flash.',
      kid: 'The crash made more gold than the whole Earth weighs. The gold in a ring may come from a crash like this one.', dist: '130 million light years' }),

    // ---------- magnetars ----------
    D('sgr1806', 'SGR 1806-20', 'magnetar', 272.1639, -20.4111, { label: MAG, hz: 0.1325, tag: 'The star that shook our atmosphere', see: 'Nothing to see through the dust. On 27 December 2004 its crust cracked, and the flash was so strong that it disturbed Earth’s upper air from across the galaxy.',
      kid: 'In a tenth of a second it gave off more energy than the Sun does in 100,000 years.', dist: 'About 30,000 to 50,000 light years' }),
    D('sgr1935', 'SGR 1935+2154', 'magnetar', 293.7320, 21.8967, { label: MAG, hz: 0.3082, tag: 'It solved the riddle of the radio flashes', see: 'Invisible. In April 2020 it sent out a radio burst a thousandth of a second long, the first time anyone caught one being made in our own galaxy.',
      kid: 'Its magnet is so strong that it could wipe a bank card from halfway to the Moon.', dist: 'Roughly 20,000 to 30,000 light years' }),
    D('sgr1900', 'SGR 1900+14', 'magnetar', 286.8097, 9.3221, { label: MAG, hz: 0.1923, tag: 'A magnet that flared in 1998', see: 'Invisible to our eyes, hiding in the Eagle near the Milky Way.',
      kid: 'Get within a thousand kilometres and the magnetism alone would pull your atoms out of shape.', dist: 'Tens of thousands of light years' }),
    D('4u0142', '4U 0142+61', 'magnetar', 26.5870, 61.7470, { label: MAG, hz: 0.1151, tag: 'A magnetar inside the big W', see: 'Invisible, but simple to point at: it is right beside the W of Cassiopeia, which is up all year from Europe.',
      kid: 'There may be a ring of dust around it, the leftovers of the star it used to be.', dist: 'About 13,000 light years' }),

    // ---------- nebulae ----------
    D('m1', 'The Crab Nebula', 'nebula', 83.6331, 22.0145, { label: NEB, alt: 'M1', kind: 'nebula', mag: 8.4, size: 6, spot: 'yes', prio: 6, field: 24, art: { shape: 2, a: [1, 0.45, 0.25], b: [0.35, 0.75, 1] }, tag: 'A star that blew up in the year 1054', see: 'A faint, oval ghost of light near the Bull’s horn. You need a dark, moonless night, and it helps to look slightly beside it.',
      kid: 'When it exploded, people in China could see it in the middle of the day for three weeks.', dist: '6,500 light years' }),
    D('catseye', 'The Cat’s Eye Nebula', 'nebula', 269.6395, 66.6330, { label: NEB, alt: 'NGC 6543', kind: 'nebula', disc: '#8ff0d8', mag: 8.1, size: 0.36, spot: 'yes', level: 2, prio: 6, field: 6, art: { shape: 3, a: [1, 0.45, 0.35], b: [0.3, 0.95, 0.85] }, tag: 'A tiny green eye in the Dragon', see: 'It looks like a star that will not focus, with a blue-green tint. That is the last breath of a dying star.',
      kid: 'Hubble’s photo shows rings inside rings, like a cat staring back at you.', dist: 'About 3,300 light years' }),
    D('clown', 'The Clown Face Nebula', 'nebula', 112.2947, 20.9118, { label: NEB, alt: 'NGC 2392', kind: 'nebula', disc: '#a8d8f0', mag: 9.2, size: 0.8, spot: 'yes', level: 2, prio: 5, field: 7, art: { shape: 3, a: [1, 0.62, 0.3], b: [0.45, 0.75, 1] }, tag: 'A little blue face in the Twins', see: 'A small round bluish haze with a star in the middle. Look slightly beside it and the haze grows, look straight at it and it shrinks.',
      kid: 'It blinks at you when you move your eye! Try it.', dist: 'Several thousand light years' }),
    D('snowball', 'The Blue Snowball', 'nebula', 351.4748, 42.5348, { label: NEB, alt: 'NGC 7662', kind: 'nebula', disc: '#86c8ff', mag: 8.3, size: 0.55, spot: 'yes', level: 2, prio: 6, field: 6, art: { shape: 1, a: [0.9, 0.4, 0.4], b: [0.3, 0.7, 1] }, tag: 'Exactly what it says', see: 'A small, round, pale blue ball that is clearly not a star.',
      kid: 'A snowball made of glowing gas, as big as a whole solar system and more.', dist: 'Several thousand light years' }),
    D('rosette', 'The Rosette Nebula', 'nebula', 97.9815, 4.9429, { label: NEB, alt: 'with the cluster NGC 2244', size: 80, mag: 4.8, spot: 'near', level: 2, prio: 5, art: { shape: 0, hole: 1, a: [1, 0.3, 0.36], b: [1, 0.6, 0.45] }, tag: 'A giant rose left of Orion', spotText: 'You can see the stars inside it', see: 'The rose itself is too faint, but the little box of stars in its middle is easy. Their light is blowing the hole in the flower.',
      kid: 'It is more than 100 light years from petal to petal.', dist: '5,000 light years' }),
    D('horsehead', 'The Horsehead Nebula', 'nebula', 85.2458, -2.4583, { label: NEB, size: 8, spot: 'near', art: { shape: 4, a: [1, 0.26, 0.34], b: [0.9, 0.42, 0.42] }, tag: 'A chess piece made of dust', spotText: 'You can see the belt star beside it', see: 'Famous in photos and nearly impossible by eye, even in big telescopes. It sits just below the left star of Orion’s belt.',
      kid: 'It is dark because the dust blocks the glowing gas behind it, like a shadow puppet.', dist: '1,400 light years' }),
    D('eagle', 'The Eagle Nebula', 'nebula', 274.7007, -13.8072, { label: NEB, alt: 'M16, the Pillars of Creation', size: 30, mag: 6.0, spot: 'near', level: 2, prio: 5, art: { shape: 5, a: [0.95, 0.6, 0.25], b: [0.25, 0.7, 0.75] }, tag: 'Home of the Pillars of Creation', spotText: 'You can see its star cluster', see: 'A loose cluster of stars in a hint of mist. The famous pillars are in there, but only big telescopes and cameras can show them.',
      kid: 'The tallest pillar is so big that light needs about four years to climb it.', dist: 'About 6,000 light years' }),
    D('veil', 'The Veil Nebula', 'nebula', 311.4156, 30.7197, { label: NEB, alt: 'Witch’s Broom', size: 70, spot: 'near', prio: 4, art: { shape: 6, a: [1, 0.32, 0.4], b: [0.3, 0.8, 1] }, tag: 'Torn threads of an exploded star', spotText: 'You can see the star in front of it', see: 'Point at the star 52 Cygni: the broom runs right past it. You need a really dark place and a special filter for the threads themselves.',
      kid: 'The explosion happened when mammoths were still walking around.', dist: '2,400 light years' }),
    D('northam', 'The North America Nebula', 'nebula', 314.8214, 44.5288, { label: NEB, alt: 'NGC 7000', size: 120, art: { shape: 0, a: [1, 0.3, 0.34], b: [0.95, 0.5, 0.5] }, tag: 'A continent of gas next to Deneb', see: 'Much bigger than the telescope’s view and very faint. From a really dark place you may see a brighter patch with just your eyes.',
      kid: 'In photos you can even find the Gulf of Mexico.', dist: 'About 2,600 light years' }),
    D('helix', 'The Helix Nebula', 'nebula', 337.4106, -20.8371, { label: NEB, alt: 'the Eye of God', size: 16, art: { shape: 1, a: [1, 0.34, 0.26], b: [0.25, 0.75, 0.95] }, tag: 'A giant eye looking back at us', see: 'Large but washed out, and low in the south from Europe. Only worth trying from a very dark place.',
      kid: 'Billions of years from now, our own Sun may look a bit like this.', dist: '650 light years' }),
    D('casa', 'Cassiopeia A', 'nebula', 350.8665, 58.8118, { label: NEB, alt: 'a supernova remnant', size: 5, art: { shape: 2, a: [1, 0.5, 0.2], b: [0.4, 0.55, 1] }, tag: 'A star that exploded about 350 years ago', see: 'Nothing for our eyes, yet it is one of the brightest things in the whole sky for a radio telescope.',
      kid: 'Oddly, almost nobody seems to have noticed the explosion. Dust was in the way.', dist: '11,000 light years' }),

    // ---------- strange places ----------
    D('tcrb', 'T Coronae Borealis', 'nova', 239.8757, 25.9202, { label: ODD, alt: 'the Blaze Star', mag: 10, spot: 'near', level: 3, prio: 5, field: 40, star: '#ffc9a0', tag: 'It explodes about every 80 years', spotText: 'A faint dot, until it blows up', see: 'Normally a very faint orange dot. It flared up in 1866 and in 1946, so astronomers expect the next outburst around now. When it goes, you will not even need a telescope.',
      kid: 'Learn where the little crown of stars is. If a new star suddenly appears in it, you will know before most people.', dist: 'About 3,000 light years' }),
    D('peg51', '51 Pegasi', 'planets', 344.3666, 20.7688, { label: ODD, mag: 5.5, spot: 'near', level: 2, prio: 4, star: '#fff0cc', art: { planets: [[4.23, 1.6]], sun: '#ffe6ae' }, tag: 'The first Sun-like star found with a planet', spotText: 'You can see the star', see: 'An ordinary yellow star, just visible by eye from a dark spot. Its planet is far too faint, but it really is there.',
      kid: 'A year there lasts four days. You would have about 90 birthdays for each one here!', dist: '50 light years' }),
    D('trappist', 'TRAPPIST-1', 'planets', 346.6223, -5.0413, { label: ODD, art: { planets: [[1.51, 1.1], [2.42, 1.1], [4.05, 0.8], [6.1, 0.9], [9.21, 1], [12.35, 1.1], [18.77, 0.75]], sun: '#ff7a4a' }, tag: 'Seven Earth-sized worlds around one star', see: 'Too faint to see. The star is tiny and red, and its seven planets are packed so close that they would look like moons in each other’s skies.',
      kid: 'Which of the seven would you visit? A few might be warm enough for water.', dist: '40 light years' }),
    D('voyager', 'Voyager 1', 'voyager', 259.09, 12.04, { label: ODD, tag: 'The most distant thing people ever made', see: 'Impossible to see: it is the size of a small car and unimaginably far away. But this is the direction it is flying in, and it is still going.',
      kid: 'It carries a golden record with music, whale song and children saying hello, in case someone finds it.', dist: 'About 26 billion km: a radio message needs a whole day' }),
    D('hdf', 'The Hubble Deep Field', 'field', 189.2058, 62.2161, { label: ODD, tag: 'An empty spot with 3,000 galaxies in it', see: 'You will see nothing special, just as astronomers expected. Then in 1995 the Hubble telescope stared at this spot by the Big Dipper for ten days.',
      kid: 'Hold a grain of sand at arm’s length. The spot is even smaller than that, and it was full of galaxies.', dist: 'Up to 12 billion light years and more' }),
    D('wow', 'The Wow! signal', 'wow', 291.38, -26.95, { label: ODD, tag: 'A radio signal nobody can explain', see: 'Nothing to see. On 15 August 1977 a radio telescope picked up a strong signal from around here. It lasted 72 seconds and was never heard again.',
      kid: 'The astronomer was so surprised that he wrote “Wow!” on the paper. Aliens? Probably not. But nobody knows.', dist: 'Unknown' }),
  ];
  SG.DEEP_GROUPS = [[HOLE, 'Black holes'], [PSR, 'Pulsars'], [NS, 'Neutron stars'], [MAG, 'Magnetars'], [NEB, 'Nebulae and exploded stars'], [ODD, 'Strange places']];
  // The ones a small telescope can really show also join the normal lists.
  SG.TARGETS.push(...SG.DEEP.filter((t) => t.spot === 'yes'));
  for (const t of SG.DEEP) SG.byId[t.id] = t;
  SG.KIND_LABEL.hidden = 'Hidden object';
})(window.SG = window.SG || {});
