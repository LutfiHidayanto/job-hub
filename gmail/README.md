# Gmail script

Once an hour, posts job-like emails to Job Hub, which suggests a Board move for you to confirm.
It can read your mail but not send, change or delete it. Job Hub keeps the sender, subject and
date, never the text.

## Setup

1. Make a random token of 32 or more characters (a password manager works). Add it in Vercel as
   `EMAIL_TOKEN` and redeploy.
2. At <https://script.google.com>, signed in to the mailbox to watch: **New project**.
3. **Project Settings**: tick **Show "appsscript.json" manifest file in editor**.
4. Back in the editor, replace `Code.gs` and `appsscript.json` with the files in this folder.
5. **Project Settings > Script Properties**: add `SITE_URL` (the https address of Job Hub) and
   `EMAIL_TOKEN` (the same token).
6. In the editor choose the function `setup` and press **Run**. Allow the permissions. Google warns
   that the app is unverified: it is your own script (**Advanced > Go to project**).
7. The log shows `{"added":…,"skipped":…}`. Run `checkMail` again: `added` should be 0.

8. After an hour or so, open **Executions** and check that a time-driven `checkMail` run completed.

`401` in the log means the two tokens differ, or Vercel was not redeployed. `307` means the site
does not have `/api/email` yet. To stop it, delete the trigger under **Triggers**.
