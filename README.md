# Stargazer

A night sky map for a small telescope. It shows what is up tonight where you are, when to look, where to point, and what it will really look like in the eyepiece.

**Open it:** https://hawusaurus.github.io/Stargazer/ (once GitHub Pages is switched on, see below)

## What it does

- **Tonight:** the best things to look at, in order, with the time window for each one.
- **Year:** which months are good for what, because the sky changes with the seasons.
- **Coming up:** meteor showers, eclipses, moon phases and planets meeting.
- **Deep space:** black holes, pulsars, magnetars, nebulae and other extreme things, at their real positions. Most cannot be seen in a small telescope, and the page says so.
- **Point at the sky:** hold your phone up and the map follows it, with an arrow to whatever you picked. If the compass is off, "Line up" fixes it with one tap on something you can really see.
- **Photo:** camera settings for your phone, worked out for the sky at the chosen time.
- **Find it with the telescope:** step-by-step star paths to faint things, worked out for the moment you are standing outside. For a small finder scope (also upside down or mirrored), a red dot, or just looking along the tube.
- **Diary:** tap "We saw it!", add a note, and collect what you have found. It stays on the device; a copy can be saved to a file and loaded on another phone.
- **Eyepiece view:** Saturn's rings, Jupiter's moons and the Moon at your own magnification. Set it under "My telescope".
- **Red light:** keeps your eyes used to the dark.
- **Options:** what the map shows, how dark your sky is, and a short introduction you can reread any time.
- **On a phone:** slide the list up to read more, or down to give the map the whole screen.

It works on both halves of the Earth. South of the Equator you get the southern sights, such as the Magellanic Clouds and Alpha Centauri, and descriptions that match the way things look from there.

## Put it on a phone

Open the address above once with internet.

- **Android (Chrome):** menu, then "Add to Home screen" or "Install app".
- **iPhone (Safari):** share button, then "Add to Home Screen".

After that it also works without signal. Your position then comes from GPS, which can take a minute or two outdoors.

## Switch on GitHub Pages

1. Open the repository on GitHub and go to **Settings**, then **Pages**.
2. Under **Source**, choose **Deploy from a branch**.
3. Choose the branch **main** and the folder **/ (root)**, then **Save**.
4. Wait a minute or two and reload. The address appears at the top.

Every later push to `main` updates the site by itself.

## Privacy

There are no accounts, no cookies and no tracking. Your location is rounded to about 1 km and stays on your device. The compass and tilt readings stay there too, and so does the diary. Only if you switch on "Check the clouds" is it rounded further, to about 10 km, and sent to the weather service [Open-Meteo](https://open-meteo.com/).

## Safety

Never point a telescope at the Sun, or near it, without a proper solar filter on the front. It can blind you in an instant.

## For tinkering

It is a plain website with no build step. Start any small web server in this folder:

```
python -m http.server 8123
```

Then open http://localhost:8123.

- `npm test` checks the maths, including planet positions against NASA JPL.
- `npm install` and `npm run build:data` rebuild the star and town data.
- When you add a file to the page, add it to the list in `sw.js` too. A test reminds you.

The light pollution value and the camera settings are estimates, meant as a good starting point.

## Licence

Made by [Dr. Evil and someone he likes very much](https://github.com/Hawusaurus). Free to use, change and share under the [MIT licence](LICENSE), as long as the licence text with its copyright line stays with it.

The star data, town list, fonts and software by others keep their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md).
