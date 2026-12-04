# RAJU COACHING — Online Teaching App (Option B)

This is a deployable full-stack starter package, not a hosted service. It includes:
- Single-shell responsive web app; views open inside the same app workspace.
- Role accounts: Admin, Manager, Staff, Teacher, Student.
- PostgreSQL schema, password hashing, JWT sessions, permission checks on backend.
- Manager-to-staff permission inheritance rule.
- Student/teacher country and state aggregation endpoints.
- Student/teacher profile completion, subjects, chapters, saved chapter details.
- AI teaching endpoint using a server-side OpenAI API key.
- Your uploaded `Complete_Chapter_Mastery_AI_Extension_Complete-v3.html` preserved as `public/chapter-engine.html`.

## Important deployment steps

1. Create a PostgreSQL database (Render PostgreSQL recommended).
2. In the database console, run `server/schema.sql`.
3. Create a Render Web Service from this project ZIP/repository.
   - Build command: `npm install`
   - Start command: `npm start`
4. Add environment variables in Render:
   - `DATABASE_URL` = PostgreSQL internal connection string
   - `JWT_SECRET` = long random secret (at least 32 random characters)
   - `SETUP_KEY` = a separate one-time setup secret
   - `OPENAI_API_KEY` = optional; required for AI teaching endpoint
   - `ALLOWED_ORIGIN` = deployed app origin (optional)
5. Open the deployed site and use the first-install Admin Setup screen.
   - Admin password must be at least 12 characters.
   - Setup key must match `SETUP_KEY`.
6. After the first Admin is created, `/api/setup` is permanently locked.

## Current scope / honest limitations

- The package provides the online foundation and core role, permissions, profile, subject, chapter and chapter-detail workflows.
- File uploads are not yet stored in cloud object storage; the legacy chapter extension still performs its own browser-side upload/read/OCR workflow. Configure S3-compatible storage (e.g. Cloudflare R2) before production use of permanent PDF/image files.
- The connected legacy chapter extension is preserved intact. Its internal AI actions are not automatically converted into server-saved lesson records by this initial integration; chapter details can be saved through the app API after a lesson-save bridge is added.
- Teacher institute/board/class multi-select hierarchy, student-to-teacher publishing/subscription mapping, manager assignment queues, staff assignment UI, advanced edit/delete forms, password reset, email verification, 2FA, and full audit coverage need the next implementation pass.
- Do not use real student data until deployment is secured, backups are configured, file storage and privacy controls are reviewed, and the remaining workflows are completed and tested.

## Role rules

- Admin creates Managers and can create Staff only under an existing Manager.
- Manager creates Staff only under their own Manager account.
- Manager cannot create/set Staff passwords. Set `STAFF_TEMP_PASSWORD` on the server for temporary staff onboarding, or have Admin create/reset the staff credential through a dedicated secure admin flow.
- Managers can grant Staff only permissions already granted to the Manager.
- All sensitive API routes validate role/scope server-side.

## Local test

Requires Node.js 20+ and PostgreSQL:
`npm install`
`npm start`
