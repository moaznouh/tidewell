# Tidewell

A focus timer where your session is a rising tide.

![A calm sea at golden hour with the time left floating on the water](docs/golden-hour.jpg)

Pick 25, 50 or 90 minutes and start. The water slowly rises, and the light goes from noon to sunset to a night with stars. You can feel how long you've been working without reading the number.

- Pause, and the sea goes still.
- When you finish, one big wave crosses the screen.
- Past sessions are saved in your browser as small marks on a tide line.
- "Demo speed" runs a whole session in about 20 seconds.

![The same sea at the end of a session, at night](docs/night.jpg)

## How it's made

Vite, TypeScript, GSAP and plain WebGL2, with no 3D library. The sea and sky are one shader. The waves are six swells added together, and the light is blended between six moments of the day. The surf sound is made in the browser and is off until you turn it on.

It works with a keyboard, on phones and with reduced motion. It lowers its own quality on slow machines and stops drawing when you can't see it.

The product page under the timer is a concept. The quotes and prices are made up.

## Run it

```
npm install
npm run dev     # http://localhost:5173
```

Fonts: Gambetta and General Sans by Indian Type Foundry, from Fontshare.
