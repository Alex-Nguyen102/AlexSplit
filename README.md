<img src="logo.svg" alt="AlexSplit logo" width="96" height="96">

# AlexSplit

**[Open AlexSplit](https://alex-nguyen102.github.io/AlexSplit/)**

Split food and other shared costs with friends. No build, no accounts, no server.

Keep several groups, split equally or by items, shares, percentages or subtotals, scan receipts, record full or part payments, open Venmo with the amount filled in, send reminders, and export to a spreadsheet.

**Host it:** put these files in a GitHub repository, then go to Settings → Pages → Deploy from a branch → `main` / root.

**Themes:** Receipt (default), Pop, Neon, Aurora and Tangerine, chosen per device. Fonts are in `fonts/` (SIL Open Font License).

**Receipts:** photos are read on your device with [Tesseract.js](https://github.com/naptha/tesseract.js) (Apache 2.0, in `ocr/`), and are never uploaded.

Data is saved in your browser. "Copy share link" puts a snapshot of the group inside the link itself, so anyone with the link can read it. It does not sync live: send a new link after changes.
