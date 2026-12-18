package app.namazvezikir.android

/** Android tarafındaki kısa metinler. Dil, uygulamada seçilen dildir (tr, en, de). */
object Txt {
    private val words: Map<String, Triple<String, String, String>> = mapOf(
        "step" to Triple("Adım", "Step", "Schritt"),
        "next" to Triple("Sonraki", "Next", "Weiter"),
        "nextZikr" to Triple("Sonraki zikir", "Next dhikr", "Nächster Dhikr"),
        "upNext" to Triple("Sıradaki", "Next up", "Als Nächstes"),
        "lastStep" to Triple("Son adım", "Last step", "Letzter Schritt"),
        "reset" to Triple("Sıfırla", "Reset", "Zurücksetzen"),
        "sure" to Triple("Emin misin?", "Are you sure?", "Sicher?"),
        "close" to Triple("Kapat", "Close", "Schließen"),
        "completed" to Triple("Tamamlandı", "Completed", "Abgeschlossen"),
        "allDone" to Triple("Bütün adımlar bitti", "All steps are done", "Alle Schritte sind fertig"),
        "timerDone" to Triple("Süre doldu, devam için dokun", "Time is up, tap to continue", "Zeit ist um, zum Fortfahren tippen"),
        "min" to Triple("En az", "At least", "Mindestens"),
        "timeLeft" to Triple("Kalan süre", "Time left", "Restzeit"),
        "readInApp" to Triple("Okumak için uygulamayı aç", "Open the app to read", "Zum Lesen App öffnen"),
        "tapHint" to Triple("Halkaya dokun ya da ses tuşuna bas", "Tap the ring or press a volume key", "Ring antippen oder Lautstärketaste drücken"),
        "volumeKeys" to Triple("Ses tuşuyla say", "Count with volume keys", "Mit Lautstärketasten zählen"),
        "plusOne" to Triple("Bir artır", "Add one", "Eins hinzufügen"),
        "channelName" to Triple("Zikir sayacı", "Dhikr counter", "Dhikr-Zähler"),
        "channelDesc" to Triple(
            "Kilit ekranında zikrin adı, sayısı ve ilerlemesi",
            "Dhikr name, count and progress on the lock screen",
            "Name, Anzahl und Fortschritt auf dem Sperrbildschirm"
        ),
        "now" to Triple("Şimdi", "Now", "Jetzt"),
        "openApp" to Triple("Vakitler için uygulamayı aç", "Open the app for times", "Für Zeiten App öffnen"),
        "tasks" to Triple("Günlük Ödevler", "Daily Tasks", "Tägliche Aufgaben"),
        "tasksShort" to Triple("Ödevler", "Tasks", "Aufgaben"),
        "tasksDone" to Triple("tamamlandı", "done", "erledigt"),
        "ayah" to Triple("ayet", "verse", "Vers"),
        "ayahLoading" to Triple("Ayetler indiriliyor", "Downloading verses", "Verse werden geladen"),
        "ayahNoNet" to Triple("Ayetler için internete bağlan, sonra yenile", "Connect to the internet, then refresh", "Mit dem Internet verbinden, dann aktualisieren"),
        "ayahSmall" to Triple("Ayet için widget'ı büyüt", "Enlarge the widget for a verse", "Widget für einen Vers vergrößern"),
        "refresh" to Triple("Başka ayet", "Another verse", "Anderer Vers"),
        "cfgTitle" to Triple("Widget ayarları", "Widget settings", "Widget-Einstellungen"),
        "cfgNew" to Triple("Widget tasarla", "Design a widget", "Widget gestalten"),
        "cfgPresets" to Triple("Hazır görünümler", "Ready-made looks", "Fertige Designs"),
        "cfgNight" to Triple("Gece", "Night", "Nacht"),
        "cfgCream" to Triple("Krem", "Cream", "Creme"),
        "cfgClear" to Triple("Saydam", "Clear", "Transparent"),
        "cfgBg" to Triple("Arka plan", "Background", "Hintergrund"),
        "cfgText" to Triple("Yazı", "Text", "Schrift"),
        "cfgAccent" to Triple("Vurgu", "Accent", "Akzent"),
        "cfgAccentHint" to Triple(
            "İçinde olunan vakit, hicri tarih, bugünün işareti, çubuk ve simgeler",
            "Current prayer, Hijri date, today's mark, bar and icons",
            "Aktuelles Gebet, Hidschri-Datum, heutiger Tag, Balken und Symbole"
        ),
        "cfgColor" to Triple("Renk", "Colour", "Farbe"),
        "cfgCustom" to Triple("Başka renk", "Other colour", "Andere Farbe"),
        "cfgHue" to Triple("Renk tonu", "Hue", "Farbton"),
        "cfgSat" to Triple("Canlılık", "Saturation", "Sättigung"),
        "cfgVal" to Triple("Aydınlık", "Brightness", "Helligkeit"),
        "cfgOk" to Triple("Tamam", "OK", "OK"),
        "cfgCancel" to Triple("Vazgeç", "Cancel", "Abbrechen"),
        "cfgOpacity" to Triple("Opaklık", "Opacity", "Deckkraft"),
        "cfgFont" to Triple("Yazı tipi", "Font", "Schriftart"),
        "cfgSize" to Triple("Yazı boyutu", "Text size", "Schriftgröße"),
        "cfgSizeHint" to Triple(
            "%100 iken yazı, widget'ın boyutuna göre kendiliğinden ayarlanır. Sığmayacak kadar büyütülürse sığan en büyük boyutta kalır.",
            "At 100% the text adapts to the widget size by itself. If it would no longer fit, it stays at the largest size that does.",
            "Bei 100 % passt sich die Schrift der Widgetgröße an. Passt sie nicht mehr, bleibt sie bei der größten passenden Größe."
        ),
        "cfgLowContrast" to Triple(
            "Bu yazı rengi bu zeminde zor okunur.",
            "This text colour is hard to read on this background.",
            "Diese Schriftfarbe ist auf diesem Hintergrund schwer lesbar."
        ),
        "cfgPreview" to Triple("Önizleme", "Preview", "Vorschau"),
        "cfgNow" to Triple("Şu anki", "Current", "Aktuell"),
        "cfgSmall" to Triple("Küçük", "Small", "Klein"),
        "cfgStrip" to Triple("Şerit", "Strip", "Streifen"),
        "cfgMedium" to Triple("Orta", "Medium", "Mittel"),
        "cfgLarge" to Triple("Büyük", "Large", "Groß"),
        "cfgAdd" to Triple("Ana ekrana ekle", "Add to home screen", "Zum Startbildschirm hinzufügen"),
        "cfgManual" to Triple(
            "Telefon bu pencereyi desteklemiyor. Ana ekranda boş bir yere uzun bas, Widget'lar bölümünden Namaz ve Zikir'i seç. 10 dakika içinde eklersen bu tasarımla gelir.",
            "This phone does not support that window. Long-press an empty spot on the home screen, open Widgets and choose Namaz ve Zikir. If you add it within 10 minutes it uses this design.",
            "Das Gerät unterstützt dieses Fenster nicht. Lange auf eine freie Stelle des Startbildschirms drücken, Widgets öffnen und Namaz ve Zikir wählen. Innerhalb von 10 Minuten hinzugefügt, nutzt es dieses Design."
        ),
        "fontSans" to Triple("Düz", "Plain", "Schlicht"),
        "fontCondensed" to Triple("Dar", "Narrow", "Schmal"),
        "fontLight" to Triple("İnce", "Light", "Leicht"),
        "fontSerif" to Triple("Klasik", "Classic", "Klassisch"),
        "fontMono" to Triple("Daktilo", "Typewriter", "Schreibmaschine"),
        "fontCursive" to Triple("El yazısı", "Handwriting", "Handschrift"),
        "cfgLight" to Triple("Açık", "Light", "Hell"),
        "cfgBlack" to Triple("Siyah", "Black", "Schwarz"),
        "cfgEmerald" to Triple("Zümrüt", "Emerald", "Smaragd"),
        "cfgShow" to Triple("Gösterilecekler", "Show", "Anzeigen"),
        "cfgArabic" to Triple("Arapça", "Arabic", "Arabisch"),
        "cfgTranslit" to Triple("Okunuş", "Transliteration", "Umschrift"),
        "cfgMeal" to Triple("Meal", "Translation", "Übersetzung"),
        "duha" to Triple("Kuşluk", "Duha", "Duha"),
        "untilDuha" to Triple("Kuşluğa kalan", "Until Duha", "Bis Duha"),
        "cfgTimes" to Triple("Ek vakitler", "Extra times", "Weitere Zeiten"),
        "cfgSunrise" to Triple("Gün doğumu", "Sunrise", "Sonnenaufgang"),
        "cfgDuha" to Triple("Kuşluk (Duha)", "Duha", "Duha"),
        "cfgTimesHint" to Triple(
            "Kuşluk, gün doğumundan 45 dakika sonra, kerahat çıkınca başlar.",
            "Duha starts 45 minutes after sunrise, when the disliked time ends.",
            "Duha beginnt 45 Minuten nach Sonnenaufgang, nach der verpönten Zeit."
        ),
        "remindChannel" to Triple("Namaz vakti hatırlatması", "Prayer time reminder", "Gebetszeit-Erinnerung"),
        "remindChannelDesc" to Triple(
            "Seçtiğin vakitlerden önce haber verir",
            "Notifies you before the prayer times you choose",
            "Erinnert vor den gewählten Gebetszeiten"
        ),
        "remindSoon" to Triple("{to} {n} dakika kaldı", "{name} in {n} minutes", "{name} in {n} Minuten"),
        "remindNow" to Triple("{name} vakti girdi", "{name} time has begun", "{name} hat begonnen"),
        "remindSuhoor" to Triple("İmsaka {n} dakika kaldı, sahur vakti", "{n} minutes until Fajr, time for suhoor", "Noch {n} Minuten bis Fadschr, Zeit für Suhur"),
        "remindSuhoorEnd" to Triple("İmsak vakti girdi, sahur bitti", "Fajr has begun, suhoor is over", "Fadschr hat begonnen, Suhur ist vorbei"),
        "remindIftar" to Triple("İftara {n} dakika kaldı", "{n} minutes until iftar", "Noch {n} Minuten bis zum Iftar"),
        "remindIftarNow" to Triple("İftar vakti girdi", "It is time for iftar", "Es ist Zeit für Iftar"),
        "remindSunrise" to Triple("Güneş doğdu", "The sun has risen", "Die Sonne ist aufgegangen"),
        "remindTest" to Triple("Hatırlatma denemesi", "Reminder test", "Test-Erinnerung"),
        "remindTestText" to Triple("Vakit hatırlatman böyle görünecek", "Your reminder will look like this", "So sieht deine Erinnerung aus"),
        "iftar" to Triple("İftar", "Iftar", "Iftar"),
        "untilIftar" to Triple("İftara kalan", "Until iftar", "Bis zum Iftar"),
        "untilImsak" to Triple("İmsaka kalan", "Until Fajr", "Bis Fadschr"),
        "left" to Triple("Kalan", "Left", "Rest"),
        "today" to Triple("Bugün", "Today", "Heute"),
        "days" to Triple("gün", "days", "Tage"),
        "day1" to Triple("gün", "day", "Tag"),
        "clock" to Triple("Saat", "Clock", "Uhr"),
        "prevMonth" to Triple("Önceki ay", "Previous month", "Voriger Monat"),
        "nextMonth" to Triple("Sonraki ay", "Next month", "Nächster Monat"),
        "cfgLook" to Triple("Görünüm", "Look", "Ansicht"),
        "cfgLookHint" to Triple(
            "Ekledikten sonra widget'a uzun basıp istediğiniz boyuta getirebilirsiniz.",
            "After adding it, long-press the widget to resize it.",
            "Nach dem Hinzufügen lange auf das Widget drücken, um die Größe zu ändern."
        ),
        "lookAuto" to Triple("Boyuta göre", "By size", "Nach Größe"),
        "lookCountdown" to Triple("Geri sayım", "Countdown", "Countdown"),
        "lookRing" to Triple("Halka", "Ring", "Ring"),
        "lookStrip" to Triple("İnce şerit", "Thin strip", "Schmaler Streifen"),
        "lookDays" to Triple("Günlük imsakiye", "Timetable", "Zeitplan"),
        "lookHijri" to Triple("Hicri tarih", "Hijri date", "Hidschri-Datum"),
        "lookNextDay" to Triple("Sıradaki mübarek gün", "Next blessed day", "Nächster gesegneter Tag"),
        "lookMonth" to Triple("Ay", "Month", "Monat"),
        "lookLeaf" to Triple("Takvim yaprağı", "Calendar leaf", "Kalenderblatt"),
        "lookWeek" to Triple("Hafta", "Week", "Woche"),
        "lookList" to Triple("Mübarek günler", "Blessed days", "Gesegnete Tage"),
        "lookTimes" to Triple("Takvim ve vakitler", "Calendar and times", "Kalender und Zeiten"),
        "lookDual" to Triple("Hicri ve miladi", "Hijri and Gregorian", "Hidschri und gregorianisch"),
        "cfgTiny" to Triple("Tek hücreyken (1×1)", "At one cell (1×1)", "Bei einer Zelle (1×1)"),
        "cfgTinyHint" to Triple(
            "En küçük boyutta iki satır, dokunması en rahat olandır.",
            "At the smallest size, two lines are the easiest to tap.",
            "In der kleinsten Größe lassen sich zwei Zeilen am leichtesten antippen."
        ),
        "tinyClock" to Triple("Saat ve hicri", "Clock and Hijri", "Uhr und Hidschri"),
        "tinyDates" to Triple("Hicri ve miladi", "Both dates", "Beide Daten"),
        "tinyAll" to Triple("Üçü birden", "All three", "Alle drei"),
        "tinyLeft" to Triple("Saat ve kalan süre", "Clock and time left", "Uhr und Restzeit"),
        "cfgGold" to Triple("Altın", "Gold", "Gold"),
        "cfgInterval" to Triple("Ne sıklıkta değişsin", "How often to change", "Wie oft wechseln"),
        "cfgDaily" to Triple("Günde bir", "Once a day", "Einmal täglich"),
        "cfgPrayer" to Triple("Her vakit", "Every prayer time", "Zu jeder Gebetszeit"),
        "cfgHourly" to Triple("Saatte bir", "Every hour", "Jede Stunde"),
        "cfgSave" to Triple("Kaydet", "Save", "Speichern")
    )

    fun get(lang: String, key: String): String {
        val w = words[key] ?: return key
        return when (lang) {
            "en" -> w.second
            "de" -> w.third
            else -> w.first
        }
    }
}
