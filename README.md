# Vex Mafia

A Persian RTL Mafia party game website. This repository includes the frontend, role artwork, and Netlify Functions used by the AI and text-to-speech features.

## Project files

- `index.html`, `app.js`, `style.css`: website UI and client logic
- `assets/roles/`: role images
- `netlify/functions/`: server-side AI and TTS endpoints
- `netlify.toml`: Netlify build configuration

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npx netlify dev
```

Set `DAHL_API_KEY` in your local Netlify environment for AI features. Keep real keys in local `.env` files or the Netlify dashboard; never commit them. Firebase client configuration in `app.js` is intended for browser use. Restrict Firebase access with Firebase Security Rules and API key restrictions in the Firebase console.

The repository contains the complete source and static assets. Netlify Functions require their environment variables and a Netlify deployment to run; GitHub hosting alone does not execute those server functions.
