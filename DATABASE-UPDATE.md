# Updating the database after pulling the latest code

Do this once after every `git pull` that brings database changes. It is safe to run again:
anything already done is skipped.

1. **Stop the backend** (close the window where `npm run dev` / `npm start` is running).
2. Open a terminal in the `backend` folder, e.g. `D:\Edusphere\backend`, and run:

   ```
   npm install
   npm run db:migrate
   ```

   This is a **dry run**: it only shows what will change and changes nothing.
3. If no step says **failed**, run:

   ```
   npm run db:migrate:apply
   ```

   Before each change a full backup of the database is saved in `backend\backups\`.
4. When it ends with **All steps finished**, start the backend again.
5. Open a terminal in the `frontend` folder, e.g. `D:\Edusphere\frontend`, run `npm install` once
   (new packages: `pdfjs-dist` shows PDFs in Lecture, `@mediapipe/tasks-vision` makes photo
   backgrounds white, `qrcode`, `jspdf` and the `@fontsource/*` fonts are used by Cards &
   certificates), then start the frontend again.

If a step fails, the steps after it are not run. Send the message shown on the screen to the
developer; once fixed, run `npm run db:migrate:apply` again (finished steps are skipped).

The database name, user and password are read from `backend\.env`, nothing else is needed.

**Uploaded files** (student / staff photos, logos, bills, papers, answer sheets, course PDFs, website pictures, card pictures) are now kept on this computer in
`backend\src\public\uploads\`. Include that folder in your backups together with the database.
Step 13 copies the files that were uploaded to Cloudinary before into that folder (it needs internet).
Details of each step: `schema-migration-handoff.md`.
