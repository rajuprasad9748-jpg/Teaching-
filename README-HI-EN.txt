RAJU COACHING — Render Deployment Package (Corrected)

IMPORTANT
This is a corrected deployable foundation package, not a finished production coaching platform. Several advanced workflows described in the project plan remain incomplete. Do not upload real student records until those features and security controls are completed and tested.

PROJECT STRUCTURE
package.json
server.js
.gitignore
public/index.html
public/chapter-engine.html
server/schema.sql
README-HI-EN.txt

RENDER SETUP
1. Create a PostgreSQL database in Render.
2. Run the complete contents of server/schema.sql in the database's SQL console.
3. Create or update the Render Web Service connected to the GitHub repository.
4. In Render > Settings > Build & Deploy:
   Build Command: npm install
   Start Command: npm start
   Root Directory: leave blank when package.json and server.js are in repository root.
5. In Render > Environment, add:
   DATABASE_URL = Internal Database URL from your Render PostgreSQL database
   JWT_SECRET = a long random secret (at least 32 characters)
   SETUP_KEY = a separate long one-time setup secret
   OPENAI_API_KEY = optional; needed only for AI teaching API
   ALLOWED_ORIGIN = optional; normally your deployed Render app origin
6. Save changes and trigger Manual Deploy > Deploy latest commit.
7. Open the live app. Choose First-time Admin Setup. Enter the exact SETUP_KEY, Admin username, full name, and a password of at least 12 characters.
8. Once Admin is created, /api/setup refuses further setup requests.

GITHUB FILE PLACEMENT
Upload the CONTENTS of this ZIP into the repository root, not an extra nested folder. The repository root must directly show package.json and server.js. The public folder must contain index.html and chapter-engine.html. The server folder must contain schema.sql.

TROUBLESHOOTING
- "Cannot find module .../server.js": package.json and server.js are not in the configured Root Directory. Put them together in the repository root or correct Root Directory.
- "node_modules: command not found": Build Command is incorrect. Set it to npm install.
- Port binding: this app listens on process.env.PORT, which Render supplies.
- Syntax errors: use the corrected server.js in this package.

SECURITY
Never commit .env, database passwords, JWT_SECRET, SETUP_KEY, or API keys to GitHub. Keep the repository private if you do not want the source code public. Never share the full DATABASE_URL in screenshots.

CURRENT SCOPE / LIMITATIONS
Included: Express backend, PostgreSQL schema, bcrypt password hashing, JWT login, first Admin setup, basic role and permission endpoints, profile completion, subjects, chapters, chapter detail records, basic AI endpoint, and the Chapter Mastery extension file.
Not yet complete: self-registration/invitation flow for student and teacher accounts, full Admin/Manager/Staff assignment screens, all permission workflows, complete teacher-to-student publishing/visibility mapping, complete chapter-engine-to-database save bridge, persistent cloud storage for uploaded PDF/images, password reset flow, email verification, 2FA, backups, and production security review.

Do not treat this foundation package as production-ready until the above limitations are addressed and tested.
