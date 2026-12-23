# DataDiet — Android APK & Updates über GitHub (0 % Java auf Linux)

Deine persönlichen Dateien (`*.xlsx`, `*-backup.json`) stehen in `.gitignore` und landen **niemals** auf GitHub.

---

## 1. Einmaliges Setup (ca. 3 Minuten)

### Schritt A: Privates GitHub-Repo anlegen & pushen
1. Auf [github.com/new](https://github.com/new) ein neues **privates** Repository erstellen (z. B. `datadiet`, ohne README/License).
2. Einmalig im Projektordner ausführen:
   ```bash
   git init -b main
   git add .
   git commit -m "Initial DataDiet v1.0"
   git remote add origin https://github.com/<DEIN_GITHUB_USER>/datadiet.git
   git push -u origin main
   ```

### Schritt B: Einmaligen Signing-Key erzeugen (für nahtlose Updates ohne Datenverlust!)
Damit dein Pixel jede neue Version einfach **drüberinstallieren („Aktualisieren“)** kann, braucht die APK immer denselben Signing-Key – das macht GitHub einmalig für dich (ohne Java auf CachyOS):

1. In deinem GitHub-Repo auf **Actions** → **Generate Android Signing Keystore (One-Time)** → **Run workflow** klicken.
2. Ein sicheres Passwort eintragen und starten (~20 Sek.).
3. Das erzeugte Artifact **`datadiet-keystore-secret`** herunterladen & entpacken (enthält `keystore-base64.txt`). *(Danach kannst du das Artifact auf GitHub löschen.)*
4. Im GitHub-Repo unter **Settings → Secrets and variables → Actions → New repository secret** diese 4 Secrets anlegen:
   - `ANDROID_KEYSTORE_BASE64` → kompletter Inhalt von `keystore-base64.txt`
   - `ANDROID_KEYSTORE_PASSWORD` → dein gewähltes Passwort
   - `ANDROID_KEY_ALIAS` → `datadiet`
   - `ANDROID_KEY_PASSWORD` → dein gewähltes Passwort

---

## 2. Erste Installation & künftige Updates auf dem Pixel 11 Pro

1. Nach dem Anlegen der Secrets unter **Actions → Build DataDiet Android APK → Run workflow** einmal starten (oder einfach bei jeder künftigen Änderung `git push`).
2. Nach ~2 Minuten erscheint unter **Releases** (rechte Sidebar im Repo) die neue **`DataDiet-v1.0.X.apk`**.
3. Auf dem Pixel im Browser öffnen → **`DataDiet-v1.0.X.apk`** herunterladen → tippen → **Installieren / Aktualisieren**.
4. Beim allerersten Start auf dem Handy unter **Phasen → Backup hochladen (.json)** einmal deine [cut-2026-12-backup.json](./cut-2026-12-backup.json) reinladen – ab dann bleiben alle Daten bei jedem Update erhalten!

## 3. Dein entspannter Workflow ab jetzt
1. Hier lokal auf **`localhost:5173`** gemeinsam neue Features bauen & testen.
2. `git add . && git commit -m "Update" && git push`
3. 2 Minuten später auf dem Pixel unter GitHub **Releases** die neue APK antippen → **Aktualisieren** → fertig!
