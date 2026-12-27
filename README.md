# MEDICAL SATHI
1. Install Node.js 18 or newer (nodejs.org).
2. Unzip, then in VS Code: File > Open Folder > medical-sathi.
3. Terminal > New Terminal, run: node server.js
4. First run only: type an admin password (10+ characters).
5. Open http://localhost:3000 and click "Admin".

Stop: Ctrl+C. Reset password: delete data/admin.json and restart.
Data is in the data folder. Back it up and keep it private (it holds patient details).

Before going live: use hosting that runs Node with a permanent disk and HTTPS, and add `; Secure` to the cookie in server.js.
Verify every doctor listing; they were collected from public directories.
