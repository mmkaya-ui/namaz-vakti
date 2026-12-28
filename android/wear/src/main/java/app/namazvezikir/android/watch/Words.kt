package app.namazvezikir.android.watch

/** Saatin kendi yazıları. Vakit, ay ve gün adları telefondan seçili dilde hazır gelir. */
object Words {
    private val words: Map<String, Triple<String, String, String>> = mapOf(
        "calendar" to Triple("Takvim", "Calendar", "Kalender"),
        "alarm" to Triple("Alarm", "Alarm", "Wecker"),
        "qibla" to Triple("Kıble", "Qibla", "Qibla"),
        "all" to Triple("Tüm vakitler", "All times", "Alle Zeiten"),
        "allShort" to Triple("Tümü", "All", "Alle"),
        "times" to Triple("Vakitler", "Times", "Zeiten"),
        "tile" to Triple("Namaz vakitleri", "Prayer times", "Gebetszeiten"),
        "left" to Triple("{t} kaldı", "{t} left", "noch {t}"),
        "h" to Triple("sa", "h", "Std."),
        "m" to Triple("dk", "min", "Min."),
        "untilDuha" to Triple("Kuşluğa kalan", "Until Duha", "Bis Duha"),
        "before" to Triple("dakika önce", "minutes before", "Minuten vorher"),
        "atTime" to Triple("vakit girince", "at its time", "zur Gebetszeit"),
        "beforeN" to Triple("{n} dk önce", "{n} min before", "{n} Min. vorher"),
        "off" to Triple("Kapalı", "Off", "Aus"),
        "ringsAt" to Triple("Çalar: {t}", "Rings at {t}", "Klingelt um {t}"),
        "both" to Triple("Titreşim ve ses", "Vibration and sound", "Vibration und Ton"),
        "vibrate" to Triple("Yalnız titreşim", "Vibration only", "Nur Vibration"),
        "sound" to Triple("Yalnız ses", "Sound only", "Nur Ton"),
        "length" to Triple("Çalma süresi", "Alarm length", "Weckdauer"),
        "times1" to Triple("kez çalar", "time", "Mal"),
        "timesN" to Triple("kez çalar", "times", "Mal"),
        "about" to Triple("Yaklaşık {t}", "About {t}", "Etwa {t}"),
        "repeat" to Triple("{n} kez, {t}", "{n}×, {t}", "{n}×, {t}"),
        "s" to Triple("sn", "s", "Sek."),
        "done" to Triple("Tamam", "Done", "Fertig"),
        "set" to Triple("Kur", "Set", "Stellen"),
        "less" to Triple("Azalt", "Less", "Weniger"),
        "more" to Triple("Artır", "More", "Mehr"),
        "stop" to Triple("Kapat", "Stop", "Aus"),
        "snooze" to Triple("5 dk sonra", "In 5 min", "In 5 Min."),
        "timeIs" to Triple("Vakit {t}", "Time {t}", "Zeit {t}"),
        "soon" to Triple("{to} {n} dk", "{name} in {n} min", "{name} in {n} Min."),
        "entered" to Triple("{name} vakti girdi", "Time for {name}", "Zeit für {name}"),
        "sunrise" to Triple("Güneş doğdu", "The sun has risen", "Die Sonne ist aufgegangen"),
        "nextIs" to Triple("Sıradaki: {name} {t}", "Next: {name} {t}", "Als Nächstes: {name} {t}"),
        "alarmChannel" to Triple("Vakit alarmı", "Prayer alarm", "Gebetswecker"),
        "allowAlarm" to Triple(
            "Alarmın görünmesi için bildirime izin ver",
            "Allow notifications so the alarm can appear",
            "Erlaube Mitteilungen, damit der Wecker erscheint"
        ),
        "allow" to Triple("İzin ver", "Allow", "Erlauben"),
        "noData" to Triple("Vakitler telefondan gelir", "Times come from your phone", "Die Zeiten kommen vom Handy"),
        "noDataHow" to Triple(
            "Telefonda Namaz ve Zikir'i aç",
            "Open Namaz ve Zikir on your phone",
            "Öffne Namaz ve Zikir auf dem Handy"
        ),
        "retry" to Triple("Yeniden dene", "Try again", "Erneut versuchen"),
        "stale" to Triple("Vakitler bitti, telefonda uygulamayı aç", "Times ran out, open the app on your phone", "Zeiten abgelaufen, öffne die App auf dem Handy"),
        "past" to Triple("Geçmiş günlerin vakti saatte yok", "No times for past days", "Keine Zeiten für vergangene Tage"),
        "week" to Triple("PtSaÇaPeCuCtPz", "MoTuWeThFrSaSu", "MoDiMiDoFrSaSo"),
        "prev" to Triple("Önceki ay", "Previous month", "Voriger Monat"),
        "next" to Triple("Sonraki ay", "Next month", "Nächster Monat"),
        "right" to Triple("sağa dön", "turn right", "nach rechts"),
        "leftTurn" to Triple("sola dön", "turn left", "nach links"),
        "error" to Triple("Hata ±{n}°", "Error ±{n}°", "Fehler ±{n}°"),
        "bySun" to Triple("Güneşe göre", "By the sun", "Nach der Sonne"),
        "metal" to Triple("Metal yakında", "Metal nearby", "Metall in der Nähe"),
        "calibrate" to Triple("Pusulayı ayarla", "Calibrate compass", "Kompass einstellen"),
        "calibrateHow" to Triple("Havada 8 çiz", "Draw an 8 in the air", "Eine 8 in die Luft malen"),
        "useSun" to Triple("Güneşle bul", "Use the sun", "Mit der Sonne"),
        "useCompass" to Triple("Pusula", "Compass", "Kompass"),
        "sun1" to Triple("Güneşi", "Point the top", "Oben zur"),
        "sun2" to Triple("üste getir", "at the sun", "Sonne drehen"),
        "sunShadow" to Triple("Gölgen aşağıda kalsın", "Your shadow at the bottom", "Schatten nach unten"),
        "sunTap" to Triple("Hazırsan dokun", "Tap when ready", "Dann antippen"),
        "sunLow" to Triple("Güneş alçakta", "The sun is low", "Die Sonne steht tief"),
        "sunLowHow" to Triple("Yükselince dene", "Try when it is higher", "Später versuchen"),
        "noCompass" to Triple("Pusula yok", "No compass", "Kein Kompass"),
        "flat" to Triple("Saati yatay tut", "Hold the watch flat", "Uhr waagerecht halten"),
        "turnOnce" to Triple("Dönerek ayarla", "Set by turning", "Durch Drehen"),
        "turn1" to Triple("Yerinde yavaşça", "Slowly turn once", "Langsam einmal"),
        "turn2" to Triple("bir tur dön", "on the spot", "im Kreis drehen"),
        "turnBad" to Triple("Alan bozuk", "Field disturbed", "Feld gestört"),
        "turnBadHow" to Triple("Birkaç adım uzaklaş", "Move a few steps", "Ein paar Schritte weg"),
        "qiblaIs" to Triple("Kıble {n}°", "Qibla {n}°", "Qibla {n}°"),
        "today" to Triple("Bugün", "Today", "Heute"),
        "tomorrow" to Triple("Yarın", "Tomorrow", "Morgen"),
        "skip" to Triple("Bir kez atla", "Skip once", "Einmal auslassen"),
        "skipHow" to Triple("Kapattığın alarm yalnız bir kez çalmaz", "What you switch off stays silent only once", "Was du ausschaltest, bleibt nur einmal stumm"),
        "skipped" to Triple("Bu sefer çalmaz", "Silent this time", "Diesmal stumm"),
        "dhikr" to Triple("Zikir", "Dhikr", "Dhikr"),
        "count" to Triple("Say", "Count", "Zählen"),
        "total" to Triple("Toplam {n}", "Total {n}", "Gesamt {n}"),
        "target" to Triple("Hedef {n}", "Goal {n}", "Ziel {n}"),
        "noTarget" to Triple("Hedefsiz", "No goal", "Ohne Ziel"),
        "reset" to Triple("Sıfırla", "Reset", "Auf null"),
        "undo" to Triple("Geri al", "Undo", "Zurück"),
        "openPhone" to Triple("Telefonu aç", "Open phone", "Handy öffnen")
    )

    fun get(lang: String, key: String): String = words[key]?.let { if (lang == "tr") it.first else if (lang == "de") it.third else it.second } ?: key

    /** "1 sa 23 dk", "23 dk". */
    fun span(lang: String, minutes: Int): String {
        val h = minutes / 60
        val m = minutes % 60
        val hours = "$h ${get(lang, "h")}"
        val mins = "$m ${get(lang, "m")}"
        return if (h == 0) mins else if (m == 0) hours else "$hours $mins"
    }

    /** "23 sn", "1 dk 30 sn". */
    fun seconds(lang: String, ms: Long): String {
        val all = ((ms + 500) / 1000).toInt()
        val s = "${all % 60} ${get(lang, "s")}"
        return if (all < 60) s else "${all / 60} ${get(lang, "m")}" + if (all % 60 == 0) "" else " $s"
    }
}
