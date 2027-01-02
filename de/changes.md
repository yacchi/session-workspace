# Änderungen

## 0.7.0 (2027-01-02)

- **Sie können jetzt auf der Einstellungsseite unter Tags eine Bedingung schreiben, die ein Tag zuweist.** Zum Beispiel weist `` Account(`*prod*`) `` das Tag den Rollen in Konten zu, deren Name prod enthält. Ein Skript ist nicht nötig. Siehe [Bedingungen schreiben](https://yacchi.github.io/session-workspace/de/customize.html#tag-conditions).
- Organisationseinstellungen können Tags mit denselben Bedingungen verteilen. Mitglieder müssen dafür kein Skript übernehmen.
- Die Tags `admin`, `poweruser` und `readonly` kommen jetzt aus Bedingungen in ihren Regeln unter Tags, nicht mehr aus dem Standardskript. Das Update ergänzt die Bedingung einmal in Ihren vorhandenen Regeln; Farben und Reihenfolge bleiben. Wenn Sie das Skript bearbeitet haben, ändert sich nichts. Wenn Sie diese Regeln gelöscht hatten, werden die Tags nicht mehr zugewiesen; legen Sie die Regeln bei Bedarf neu an.
- **Sie können die Einstellungen Ihrer Organisation jetzt mit einem Formular auf dieser Website erstellen.** Sie können mit Ihren eigenen aktuellen Einstellungen beginnen und das Ergebnis ansehen, ohne etwas zu speichern. Ihre Einstellungen gelangen erst auf die Seite, wenn Sie sie in der Erweiterung geprüft und die Übergabe bestätigt haben, und die Seite sendet und speichert sie nicht. Siehe [Organisationseinstellungen erstellen](https://yacchi.github.io/session-workspace/de/organization.html).

## 0.6.1 (2026-12-30)

- **Ein Einrichtungslink öffnet jetzt die Organisationseinstellungen auf der Einstellungsseite, wo Sie zustimmen, prüfen und anwenden.** Bisher öffnete sich eine eigene Seite. Zuerst sehen Sie nur, womit verbunden wird, und eine kurze Erklärung. Berechtigungssätze und Bucket stehen unter „Details“. Bereits verteilte Links funktionieren weiterhin.
- Beim Hinzufügen eines Portals geht nicht gespeicherter Text im Editor für die Konfigurationsdatei nicht mehr verloren.

## 0.6.0 (2026-12-29)

- **Zum Einrichten der Organisationseinstellungen genügt jetzt ein Einrichtungslink.** Administratoren erstellen einen Link und geben ihn weiter. Mitglieder prüfen das Ziel, genehmigen es, sehen die Einstellungen durch und wenden sie an. Vor der Genehmigung wird nichts gespeichert. Bereits verteilte Einrichtungscodes funktionieren weiterhin. Sie können einen Link vor dem Versenden prüfen, ohne etwas zu speichern oder anzuwenden. Die Einstellungen können auch in einem vorhandenen Bucket liegen. Siehe [Einrichtungslink erstellen](https://yacchi.github.io/session-workspace/de/setup-link.html).
- **Ein geöffnetes IAM-Identity-Center-Portal lässt sich jetzt mit einem Klick auf „Hinzufügen“ hinzufügen.** Name und Detailangaben sind nicht nötig. Den Namen können Sie später ändern.
- Ist Ihnen im Portal der Berechtigungssatz zum Lesen der Organisationseinstellungen zugewiesen, bietet das Popup diese Einstellungen jetzt an.
- Enthalten die Organisationseinstellungen einen Namen für das Portal, erhält der hinzugefügte Provider diesen Namen. Selbst vergebene Namen bleiben unverändert.
- **Ist Multi-Session ausgeschaltet, zeigt das Popup dies jetzt an; mit „Einschalten“ aktivieren Sie es.** Angemeldete Sitzungen bleiben bestehen.
- Behoben: Waren zwei Kopien dieser Erweiterung installiert, konnte die Leiste auf der AWS-Seite zur Sitzungsauswahl so flackern, dass sie nicht bedienbar war.

## 0.5.0 (2026-12-25)

- **Die mit „AI-Agenten fragen“ kopierte Anfrage umfasst nur noch wenige Zeilen statt rund 500.** So sehen Sie, was Sie weitergeben. Schritte und Bridge-Programm werden von dieser Website geladen, und das Programm wird vor dem Start geprüft. Siehe [Konfigurieren mit einem KI-Agenten](https://yacchi.github.io/session-workspace/de/ai.html).
- **„Meistgenutzt“ im Popup zählte die verwendeten Profile fast nie; das ist behoben.** Die Zählung ging verloren, wenn sich das Popup direkt nach einem Wechsel schloss. Frühere Wechsel wurden nicht gespeichert, daher beginnt die Zählung mit dem ersten Wechsel nach dem Update.
- **Beim Öffnen eines Links zum Rollenwechsel (`https://signin.aws.amazon.com/switchrole?account=…&roleName=…`) zeigt das Popup jetzt nur die Rollen dieses Kontos.** Die gewählte Rolle wird im selben Tab geöffnet. Fehlt die Rolle aus dem Link in Ihrer Konfiguration, können Sie eine andere Rolle desselben Kontos wählen. Wenn Sie nicht bei AWS angemeldet sind, entfernt AWS das Konto aus dem Link, und die Liste wird nicht eingegrenzt.
- Behoben: Bei einem Link zu einem Konto, das nicht in Ihrer Konfiguration steht, ließ sich im Popup keine Rolle öffnen.
- **Das Popup zeigt jetzt an, wenn eine neue Version bereit ist, mit der Schaltfläche „Aktualisieren“.** Der Browser installiert ein Update nicht, solange die Erweiterung verwendet wird; eine veraltete Version blieb so unbemerkt. Auf der Einstellungsseite können Sie unter der Versionsnummer auch selbst **Nach Updates suchen**. Beim Aktualisieren wird die Einstellungsseite geschlossen. Speichern Sie Ihre Änderungen vorher.

## 0.4.1 (2026-12-25)

- **Behoben: Zum Lesen aus S3 ließen sich mehrere Berechtigungssätze angeben, aber nur eine S3-URL.** Jeder Berechtigungssatz kann jetzt eine eigene URL haben. Mit einer gemeinsamen Konfiguration lesen Personen mit eigenem Berechtigungssatz ihre eigene Datei, alle anderen die ihrer Gruppe. Siehe [Provider](https://yacchi.github.io/session-workspace/de/providers.html#s3-url-per-permission-set). Aktualisieren Sie alle Browser auf 0.4.1, bevor Sie mehrere URLs verwenden.

## 0.4.0 (2026-12-25)

- **Ein Console-Link ohne Konto zeigt jetzt auch dann die AWS-Sitzungsauswahl, wenn nur eine Sitzung offen ist.** AWS öffnet einen solchen Link ohne Rückfrage in dieser Sitzung, auch wenn er für ein anderes Konto gedacht war. Um dieses Verhalten wiederherzustellen, schalten Sie auf der Einstellungsseite **Auch bei nur einer Sitzung die Sitzungsauswahl für Links ohne Konto anzeigen** aus. Siehe [Hilfe](https://yacchi.github.io/session-workspace/de/help.html#session-chooser).
- Ein Anmeldelink mit Kontonummer (`https://<Konto>.signin.aws.amazon.com/console`) wird nicht mehr in einer Sitzung eines anderen Kontos geöffnet.
- **Rolle wählen** und die Profile-Namen erscheinen jetzt auch auf der neuen AWS-Sitzungsseite „AWS sign-ins“.

## 0.3.4 (2026-12-23)

- **Behoben: Lag ein Tab der AWS Console lange im Hintergrund, funktionierte die Erweiterung in anderen Tabs unter Umständen nicht mehr.** Sie wartete auf die Antwort eines Tabs, den der Browser in den Ruhezustand versetzt hatte.
- **Nach dem Klick auf eine Rolle steht links im Popup „… wird geöffnet…“, bis die Rolle geöffnet ist.**
- Der Hinweis bei nicht antwortendem Hintergrundprozess hat jetzt die Schaltfläche **Erweiterung neu starten**. Ihre Einstellungen bleiben erhalten. Siehe [Fehlerbehebung](https://yacchi.github.io/session-workspace/de/help.html#stays-on-loading).

## 0.3.3 (2026-12-23)

- **Behoben: Ein Klick direkt nach dem Öffnen des Popups konnte zu einer anderen als der gewünschten Rolle wechseln.** Offene Sitzungen kommen kurz darauf oben in die Liste und schieben die Zeilen nach unten. Eine gerade verschobene Zeile reagiert jetzt eine halbe Sekunde lang nicht auf die Maus. Wenn ein Klick nichts bewirkt, klicken Sie noch einmal.
- **Das Weiterwechseln von einer Rolle, zu der zwei Profile führen, funktioniert wieder zuverlässig.** Wurde eine Sitzung des einen Profils geschlossen und dieselbe Rolle über das andere geöffnet, konnte der Name des ersten Profils erhalten bleiben, und der Wechsel zur nächsten Rolle schlug fehl.
- **„Zustand dieser Erweiterung teilen“ unter „Diagnose“ ersetzt Namen jetzt durch Platzhalter.** Profile, Konten, Rollen, Benutzer und andere Namen erscheinen als `profile-1` usw.; derselbe Name erhält immer denselben Platzhalter. Wenn Sie die echten Namen brauchen, wählen Sie „Echte Namen einschließen“.
- „Diagnose“ verlinkt auf eine [Seite zum Melden von Problemen](https://yacchi.github.io/session-workspace/de/report.html), über die Sie den Autor informieren, ohne etwas zu veröffentlichen. Die Erweiterung sendet den Bericht nie von selbst.
- Der Hinweis bei nicht antwortendem Hintergrundprozess und „Diagnose“ verlinken jetzt auf die [Fehlerbehebung](https://yacchi.github.io/session-workspace/de/help.html).

## 0.3.2 (2026-12-22)

- **Das Popup zeigt die gespeicherte Rollenliste sofort an.** Bisher wartete es auf die Sitzungsliste von AWS, sodass eine langsame Antwort alle Rollen verzögerte. Offene Sitzungen werden ergänzt, sobald die Antworten eintreffen.
- Wenn der Hintergrundprozess der Erweiterung nicht antwortet, bleiben Popup und Einstellungsseite nicht mehr beim Laden stehen. Sie zeigen, wie sich das beheben lässt (Erweiterung aus- und wieder einschalten), die gespeicherten Einstellungen bleiben sichtbar, und der Diagnosebericht lässt sich weiterhin speichern.
- Die Erweiterung hält ihren Hintergrundprozess nicht mehr aktiv, wenn er nicht gebraucht wird. Die Berechtigung `idle` wird nicht mehr angefordert.

## 0.3.1 (2026-12-21)

- **Die Tabelle der wirksamen Konfiguration lässt sich mit denselben Tag-Schaltflächen wie im Popup filtern.** Es bleiben nur Profile, die alle gedrückten Tags tragen; die Schaltflächen wirken zusammen mit dem Suchfeld.
- Die rechte Seite der Einstellungsseite reicht jetzt bis zum unteren Fensterrand; die Version steht unter dem Menü. Die Bedienelemente über der Tabelle stehen in einer Zeile, und die Spaltenauswahl lässt sich einklappen.
- Kurze Erklärungen aus ein oder zwei Sätzen brechen nicht mehr vorzeitig um, wenn genug Platz ist.
- In der Provider-Liste ist die Spalte der Bezeichnungen auf allen Karten gleich breit.

## 0.3.0 (2026-12-21)

- **Einstellungen der Organisation.** Eine Administratorin oder ein Administrator kann Provider, Tag-Regeln und Einstellungen mit einem Dokument in einem Bucket des AWS-Kontos der Organisation (`session-workspace-<account>-<region>-an`) verteilen. Jeder Eintrag ist entweder „fest“ (Benutzer können ihn nicht ändern) oder „empfohlen“ (ein Startwert). Wo das Dokument gelesen wird, geben die verwaltete Richtlinie von Chrome, ein Einrichtungscode oder ein `[sso-session]` in der Konfigurationsdatei an. Benutzer prüfen den Inhalt einmal, bevor er zum ersten Mal angewendet wird. Siehe die [Seite für Administratoren](https://yacchi.github.io/session-workspace/de/admin.html).
- **Die Identität, die S3 liest, lässt sich als Konto und Permission Set angeben.** Schreiben Sie `sws_s3_account_id` und `sws_s3_role_name` in das `[sso-session]`. Das Permission Set darf ein Muster wie `User*, GroupDev` sein: Die Muster werden von links nach rechts gegen Ihre zugewiesenen Permission Sets geprüft, und das erste Muster, das genau eines trifft, wird verwendet. Dieselben wenigen Zeilen können an alle in einem Team gehen.
- `sws_s3_profile` entfällt. Steht es in der Konfigurationsdatei, wird es durch das Konto und das Permission Set des Profils ersetzt, auf das es verwies. Ist das nicht möglich (zum Beispiel bei einer Kette mit `role_arn`), zeigt eine Warnung die neuen Schlüssel.
- Im Provider-Editor lassen sich bei bestehender Verbindung das Konto und das Permission Set aus Listen auswählen.
- Das in 0.2.1 hinzugefügte Verhalten, das Leseprofil als `default` zu behandeln, wenn die abgerufene Konfiguration keines enthielt, entfällt. Profile mit `sso_session` in der abgerufenen Konfiguration sind die Ausgangspunkte von Ketten.
- **Die automatische Erneuerung entfällt.** Eine abgelaufene Sitzung wird über die Schaltfläche **Diese Rolle fortsetzen** auf der abgelaufenen Seite oder über das Popup wieder geöffnet, sodass die Erweiterung nie eine neue AWS-Sitzung ausstellt, die Sie nicht angefordert haben. `sws_auto_renew` und `renew_before_minutes` werden ignoriert, falls vorhanden.
- **Nur die Konfigurationsdatei und das Skript werden synchronisiert.** Provider und Anzeigeeinstellungen werden auf jedem Gerät aus der Konfigurationsdatei neu aufgebaut. Sortierung, Tabellenspalten und AWS-Projekte lassen sich nun ebenfalls dort schreiben (`profile_order`, `effective_columns`, `aws_projects`). Was 0.2.x noch synchronisiert hat, wird beim ersten Start einmal übernommen. Stammen synchronisierte Daten von einer neueren Version der Erweiterung, wird das Speichern angehalten, und die Erweiterung bittet um ein Update.
- **Ein geöffnetes IAM-Identity-Center-Portal wird erkannt und als neuer Provider angeboten.** Bei einer Start-URL der Form `ssoins-….portal.<region>.app.aws` kann `sso_region` entfallen.
- Die Provider-Liste wird erneut abgerufen, wenn das Popup oder die Einstellungsseite geöffnet wird und die Liste älter als die Cache-Dauer ist (standardmäßig 60 Minuten, einstellbar).
- **Die Einstellungsseite ist neu gegliedert.** Das Menü folgt der Reihenfolge, in der eine Konfiguration aufgebaut wird, Tags bilden eine einzige Tabelle (Profilanzahl, Reihenfolge per Ziehen ändern), und Erklärungen stehen als kurze Zeilen neben den Feldern mit Links zu diesem Leitfaden.
- Behoben: Handgeschriebene Profile verschwanden manchmal aus der Liste, nachdem ein Provider gespeichert wurde.
- Die Einstellungsseite zeigt die Version und verlinkt auf ihr GitHub-Release. Mit den Schritten unter [Die installierte Version überprüfen](https://yacchi.github.io/session-workspace/de/verify.html) können Sie prüfen, ob die Version aus dem Chrome Web Store aus dem Code dieses Repositorys gebaut wurde.

## 0.2.1 (2026-12-18)

- Sind mehrere Provider verbunden, wird ein `source_profile`-Name jetzt nur noch unter den Profilen des Providers gesucht, aus dem er stammt. Zuvor konnte ein Name, den zwei Provider verwenden – meist `default` –, eine Rollenkette beim Profil der anderen Organisation beginnen, und AWS lehnte den Wechsel ab.
- Ein `default` eines Providers, das nicht in dessen eigener Konfiguration steht, bedeutet jetzt das Profil, mit dem der Provider seine Konfiguration liest, zugeordnet über Identity Center, Konto und Permission Set statt über den Namen.
- Aus Profilnamen abgeleitete Kontonamen werden für jeden Provider getrennt ermittelt, sodass die Namen eines Providers nicht mehr bei den Profilen eines anderen erscheinen.

## 0.2.0 (2026-12-18)

- **Tags färben die Liste.** Das Standardskript versieht jedes Profil anhand seines Rollennamens mit `admin`, `poweruser` oder `readonly`, und im Abschnitt „Tags“ der Einstellungen erhalten diese Tags eine Farbe. Die Regeln werden einmal angelegt und sind Ihre zum Ändern. Eine Farbe kann als Code (`#c0392b`) eingegeben werden. Eine Einstellung legt fest, ob die Farbe eines Tags Vorrang vor einem `color` hat, das das Profil selbst angibt, für aus AESR eingefügte Konfigurationen.
- **Jedes Profil trägt den Namen seines Providers als Tag.**
- **Im Popup mehrere Tags wählen.** Die Liste zeigt die Profile, die alle gewählten Tags haben, und die Auswahl bleibt beim erneuten Öffnen des Popups erhalten. Sie wird nur auf diesem Gerät gespeichert, sodass ein Arbeitsrechner und ein privater Rechner jeweils mit ihren eigenen Tags beginnen können.
- **Hilfe neben jeder Einstellung.** Ein „?“ neben einer Einstellung öffnet eine kurze Erklärung mit einer Animation dessen, was sie bewirkt.
- **Provider in der Konfigurationsdatei.** Ein Provider kann in einem Abschnitt `[sso-session]` deklariert werden, und Tag-Regeln und Einstellungen werden als INI in der Konfiguration gehalten, sodass eine einzige Datei die gesamte Einrichtung beschreibt.
- **S3-Schlüssel mit Variablen.** Eine S3-URL kann den Namen oder die E-Mail-Adresse des angemeldeten Benutzers enthalten (`{sso_user_name}`, `{sso_email}`, `{sso_attr:localpart}`); die Provider-Details zeigen den Schlüssel mit eingesetzten Werten.
- Ein fehlgeschlagener Abruf wird jetzt gemeldet, statt stillschweigend die alten Profile zu behalten, und als `binary/octet-stream` gespeicherte S3-Objekte werden gelesen.
- Die Bildschirmtexte wurden in einfachen Worten neu geschrieben, mit den Bezeichnungen, die AWS verwendet.

## 0.1.0 (2026-12-14)

Die erste Veröffentlichung.
