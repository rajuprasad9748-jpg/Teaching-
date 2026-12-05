# EduNexus Teaching App (Complete Extension Package)

## Included Files
- `index.html` — Main web application entry point
- `styles.css` — Mobile-first responsive styling and nested navigation UI
- `store.js` — Client state storage + optional backend sync + permission catalog
- `chapter.js` — Step-by-step teaching generator for PDF / Text / Image chapter workflows
- `app.js` — Full multi-role login, first-time protected admin setup, nested views, geo-filtering, access delegation, and Student/Teacher workflows
- `server.js` — Node.js / Express backend with JSON persistence (`data/store.json`)
- `package.json` — Node dependencies and start script

## How to Run
1. Open terminal in this folder.
2. Run `npm install`
3. Run `npm start`
4. Open `http://localhost:3000` (or open `index.html` directly for local browser testing).

## Default First-Time Setup Key
- `MASTER-SETUP-2026` (can also be overridden via `ADMIN_SETUP_KEY` environment variable).
