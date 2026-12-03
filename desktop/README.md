# Fricly desktop

Fenêtre Tauri sur le serveur Fricly déjà lancé. Ni Postgres, ni l'API ne sont dans l'application.

1. Démarrez Fricly (`docker compose up --build` à la racine, ou le frontend sur le port 3000).
2. Dans ce dossier : `npm install` puis `npm run tauri dev`.

La première compilation Rust prend quelques minutes. La fenêtre ouvre `http://localhost:3000` si ce port répond. Pour une autre adresse : menu **Fricly → Changer de serveur…** (Ctrl/Cmd+Maj+L). L'adresse est enregistrée dans le dossier de config de l'application (`server-url.txt`), pas le mot de passe.

Application empaquetée : `npm run tauri build`. Sur macOS, le `.app` est dans `src-tauri/target/release/bundle`.
