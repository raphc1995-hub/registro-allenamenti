# Registro allenamenti (app da telefono, senza server)

Rispondi all'utente **in italiano**, con parole semplici: non è un programmatore e spesso scrive dal telefono.

## Regola numero uno: questo deposito è pubblico
Non deve MAI contenere la scheda vera, pesi, sedute, dati sulla salute, nomi di palestre o di persone. Vale anche per i messaggi dei commit e le pull request.
Se l'utente allega un file `registro-allenamenti-*.json` o `.txt` (il suo backup) si legge e si modifica fuori dal deposito, e non si aggiunge mai a git.

## Cosa c'è
- Indirizzo: https://raphc1995-hub.github.io/registro-allenamenti/
- `docs/` è il sito (GitHub Pages, ramo `main`, cartella `/docs`): quello che arriva su `main` arriva sul telefono.
  - `index.html`: pagina e stili. `app.js`: tutta la logica, JavaScript semplice, nessuna compilazione e nessuna libreria.
  - `sw.js`: copia dei file per usare l'app senza rete. **Un file nuovo in `docs/` va aggiunto all'elenco `FILE`.** Non serve cambiare un numero di versione: l'app si accorge da sola dei file diversi e mostra «Aggiorna».
  - `voce/*.mp3`: le tre frasi del timer («Recupero minimo finito, puoi partire.», «Ancora quindici secondi.», «Si riparte!»), registrate con `edge-tts`, voce `en-US-BrianMultilingualNeural`, velocità `+14%`. Per cambiarne una si rifà il file con lo stesso nome.
- `VERSIONI.md`: nome e descrizione di ogni versione. **Ogni novità è un commit separato**, con una riga lì e la costante `VERSIONE` in `app.js` aggiornata, così si può togliere da sola.
- `prove/dati-finti.json`: backup inventato, da caricare al primo avvio per provare. `prove/controlla.js`: controlli automatici.

## Dove stanno i dati
Solo nel `localStorage` del telefono, chiavi `allenamenti-*`:
`-v1` sedute e ciclo (`{sedute,cfg}`), `-scheda-v1` scheda, `-storico-v1` archivio vecchio, `-bozza-v1` workout in corso, `-timer-v1`, `-suono-v1`, `-palestra-v1`, `-mattino-v1` (non più usata: la domanda della mattina dopo è stata tolta), `-backup-v1` data dell'ultimo backup, `-da-copiare-v1` ci sono sedute senza backup, `-copia-v1` quando è uscita l'ultima copia dal telefono, `-impostazioni-v1` suoneria, voce, vibrazione e schermo (restano sul telefono, non vanno nel backup), `-github-v1` collegamento per il backup automatico, **chiave di accesso compresa**: non deve mai finire nel backup, a schermo o in git.
- **Non rinominare le chiavi e non cambiare la forma dei dati** senza una conversione automatica provata: sul telefono ci sono dati veri e nessun server da cui recuperarli.
- L'indirizzo del sito non deve cambiare (nome del deposito, nome utente, cartella): i dati sono legati all'indirizzo.
- Il formato del backup (`formato:"registro-allenamenti"`) deve restare leggibile anche per i file vecchi.

## Cambiare la scheda (esercizi, serie, ripetizioni)
La scheda non è qui: è nel backup, alla voce `scheda`. Quindi:
1. l'utente fa Storico → Backup e allega il file;
2. modifica solo ciò che chiede dentro `scheda` e cambia `scheda.versione`; `sedute` e `storico` restano identici. Gli `id` degli esercizi e le `chiave` esistenti non si cambiano: tengono insieme lo storico. Un esercizio nuovo ha `id` e `chiave` nuovi;
3. restituisci il file; l'utente lo carica in Storico → Backup → Ripristina e spunta «Usa la scheda di questo file».

## Scelte già fatte, da non cambiare di propria iniziativa
- Il numero di serie viene dalla scheda: niente tasti «+ serie» o «− serie». L'app non cambia da sola la programmazione.
- Dati prescritti e dati registrati restano sempre distinti. Lo storico non diventa mai una prescrizione.
- Due palestre: stesso programma e stesso giro, ma pesi, unità, regolazioni e record separati. Nessuna conversione fra unità.
- La ✓ avvia il timer solo se è fermo o finito. Il tasto del timer sta fuori da «Altro»; tecnica e pesi precedenti sono pannelli separati.
- Dopo il salvataggio il workout resta visibile e compilato. Oltre l'ultimo giro si può proseguire con i suoi RIR. Il deload non è obbligatorio.
- Un solo esercizio aperto alla volta, schermate compatte. Conta la semplicità d'uso in palestra.
- Niente peso corporeo nell'app. Nessun invio di dati fuori dal telefono, con una sola eccezione voluta dall'utente: il backup automatico su un suo deposito GitHub **privato**, spento finché non lo attiva. Nessuna statistica d'uso, nessuna libreria esterna.

## Se la pubblicazione resta bloccata
Il sito si aggiorna di solito in un minuto. Se la pubblicazione resta «in coda», non annullarla né riavviarla: il riavvio può restare appeso senza poter più essere fermato. Il telefono continua con la versione che ha. Guarda githubstatus.com; la prossima modifica vera su `main` fa partire una pubblicazione nuova.

## Prima di consegnare una modifica
1. `node prove/controlla.js`
2. `python3 -m http.server 8792` dalla cartella principale, apri `/docs/`, carica `prove/dati-finti.json` e prova **a 360 px di larghezza**: compila una serie, salva, annulla, correggi, cambia palestra, Storico, Statistiche, Backup. Niente scorrimento orizzontale, niente errori in console.
3. Se non hai potuto provare qualcosa, dillo. Comincia il resoconto con «Completo» o «Parziale» e cosa manca.
4. Modifica solo ciò che è stato chiesto. Lavora su un ramo e chiedi conferma prima di unirlo a `main`.
5. Ricorda all'utente: prima un backup, poi riaprire l'app con la rete e toccare «Aggiorna».
