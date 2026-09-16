# Eatings — Your Food Log

A private, mobile-first food tracker. Log what you eat throughout the day, sorted into **Breakfast / Lunch / Dinner / Snack**, and see your calories (and optional protein/carbs/fat) roll up against your daily goals.

## How it works

- **Today page** — a calorie ring, remaining calories, and entry count sit at the top, with macro bars below if you've set protein/carb/fat goals. Your day is grouped into meal sections; tap **+ Add** under any meal to log something.
- **+ button** (bottom right) — quickest way to log a new entry from anywhere.
- **Tap an entry** to edit or delete it.
- **History page** — every day you've logged, with its total calories, oldest to newest. Tap a day to open it on the Today page (you can also step backward/forward a day at a time with the ‹ › arrows).
- **Foods page** — save the meals/snacks you eat often (name, calories, macros, icon). Tap a saved food to log it to today in one or two taps — no retyping.
- **More page** — set your daily calorie/protein/carb/fat goals, switch Light/Dark/System appearance, export or import a backup, or reset everything.

## What's in this folder

```
index.html              → the app itself
assets/css/style.css    → all styling
assets/js/app.js        → all app logic
assets/icons/           → app icons (72–512px) + apple touch icon
manifest.json           → PWA manifest (lets you "Add to Home Screen")
favicon.svg / .png      → browser tab icon
```

## How to use it

**Quickest:** just double-click `index.html` to open it in your browser. It works fully offline after the first load (only the Google Fonts stylesheet needs internet — everything else runs locally).

**To host it** (so you can open it from your phone anywhere):
1. Upload this whole folder to any static host — GitHub Pages, Netlify, Vercel, or even a plain web server.
2. Keep the folder structure exactly as-is (`index.html` at the root, `assets/` beside it).

**To install it like an app on your phone:**
1. Open the hosted site in Chrome (Android) or Safari (iPhone).
2. Tap the browser menu → "Add to Home Screen".
3. It'll open full-screen, no address bar, with its own icon.

## Your data

All entries, saved foods, and goals are stored only on this device, in this browser's local storage — there's no server, no account, no tracking. That means:
- Data is tied to **this specific browser** on **this specific device**. Opening the site in a different browser (or a private/incognito window) starts fresh.
- Clearing your browser's site data/cookies for this page will erase it.
- Use **More → Export backup** regularly to save a `.json` copy, and **Import backup** to restore it — this is also how you move your data to another device or browser.

If you open `index.html` straight from your file system in a browser that restricts local storage on `file://` pages, saving may not work — in that case, host the folder (see above) and use the hosted URL instead.
