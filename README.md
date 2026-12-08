# Handball Scoring App – Testversion 1.5.0-test.2

Testadresse: https://surri8.github.io/Wurfbild-Test/

Diese Version ist nur zum Ausprobieren. Sie speichert ihre Spiele getrennt von der Live-App
(https://surri8.github.io/Wurfbild-Andreas/) und legt beim Abgleich über GitHub alles im Ordner `test/`
des Daten-Repositorys ab. Die Live-App bleibt dadurch unberührt.

Neu gegenüber 1.4.0:
- Nachbereitung: Clips aus einem Ordner automatisch den Würfen zuordnen (Dateiname „Nachname_Nummer.mp4“).
- Abgleich über GitHub: Spiele zwischen iPad und Laptop abgleichen, sobald Internet da ist.

Neu in 1.5.0-test.2:
- Chrome und Edge merken sich den Clip-Ordner pro Spiel. Nach einem Neustart öffnet er sich von selbst
  oder mit einem Klick auf „Ordner öffnen“. Safari und Firefox können das nicht; dort den Ordner neu wählen.
- Korrekturen der Zuordnung bleiben gespeichert und werden mit dem Spiel abgeglichen:
  „Clip“ beim Wurf (andere Datei, „Kein Clip – beim Zählen überspringen“) und
  „Gehört zu keinem Wurf – ignorieren“ in „Zuordnung prüfen“.
