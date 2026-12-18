import type { Lang } from '@/types';

export type GuideId =
  | 'times'
  | 'zikr'
  | 'quran'
  | 'reminders'
  | 'screen'
  | 'volume'
  | 'floating'
  | 'widgets'
  | 'settings';

/** only: yalnızca Android uygulamasında ('app') ya da yalnızca sitede ('web') geçerli olan anlatım. */
type Only = 'app' | 'web';

export interface GuideSection {
  id: GuideId;
  title: string;
  only?: Only;
  items: { label: string; text: string; only?: Only }[];
}

/**
 * Kullanım kılavuzu. Süslü parantez içindeki adlar ekrandaki düğmelerin kendi metniyle değişir
 * ({lockscreenZikr} → "Kilit Ekranı"); böylece anlatım ekranla her dilde aynı kalır.
 */
export const GUIDE: Record<Lang, GuideSection[]> = {
  tr: [
    {
      id: 'times',
      title: 'Namaz Vakitleri',
      items: [
        { label: 'Kalan süre', text: 'Yeşil alanda sıradaki namaz vaktine kalan süre ve seçtiğiniz konum yer alır.' },
        { label: 'Hesaplama', text: 'Vakitler internet gerekmeden telefonunuzda hesaplanır. Standart veya Hanefi seçimi yalnızca ikindi vaktini değiştirir.' },
        { label: 'Vakt-i İcabet ve kerahat', text: 'Bulunduğunuz yere ve güne göre her gün yeniden hesaplanır.' },
        { label: 'Dakika farkı', text: 'Yaşadığınız yerin takvimiyle fark görürseniz Ayarlar’daki “{timeAdjustments}” bölümünden her vakte dakika ekleyip çıkarabilirsiniz.' }
      ]
    },
    {
      id: 'zikr',
      title: 'Tesbihat ve Zikir',
      items: [
        { label: 'Vaktin tesbihatı', text: 'Sayfaya geçtiğinizde günün vaktine uyan liste açılır. Başka bir liste seçerseniz o vakit boyunca seçiminiz korunur. Ayarlar’daki “{autoZikr}” ile kapatabilirsiniz.' },
        { label: 'Zikir çekme', text: 'Büyük daireye dokundukça sayı artar. Sayılı zikirler tamamlanınca kendiliğinden sıradakine geçer; okuma ve süreli adımlarda geçişi siz yaparsınız.' },
        { label: 'Süreli zikir', text: 'Süre dolunca haber verilir. Sıradaki zikre, siz hazır olduğunuzda geçilir.' },
        { label: '{personalZikr}', text: '“{addZikr}” ile sayılı, sınırsız veya süreli kendi zikirlerinizi ekleyebilirsiniz.' },
        { label: 'Baştan başlama', text: '“{reset}” yalnızca içinde bulunduğunuz zikri, “{resetTime}” o vaktin bütün tesbihatını baştan başlatır.' }
      ]
    },
    {
      id: 'quran',
      title: 'Kur’an-ı Kerim',
      items: [
        { label: 'Okuma', text: 'Kur’an-ı Kerim, en son açtığınız sayfadan Arapçası, okunuşu ve mealiyle devam eder. Oklarla sayfalar arasında gezinir, yenile düğmesiyle başka bir sayfa açarsınız.' },
        { label: 'İnternetsiz okuma', text: 'Ayarlar’daki “{downloadFull}” ile 604 sayfanın tamamı telefonunuza kaydedilir.' }
      ]
    },
    {
      id: 'reminders',
      title: 'Vakit Hatırlatması',
      only: 'app',
      items: [
        { label: 'Kurma', text: 'Ayarlar’daki “{remindersTitle}” bölümünde her vakit için ayrı seçim yaparsınız: vakit girince ya da 5 ile 90 dakika önce.' },
        { label: 'Ses ve titreşim', text: 'Sesi seçer, titreşimi açıp kapatırsınız. “{reminderTest}” ile nasıl duyulacağını önceden dinleyebilirsiniz.' },
        { label: 'Uygulama kapalıyken', text: 'Hatırlatma yine gelir. Telefonunuz sessizdeyse ses çıkmaz.' },
        { label: 'Geç gelirse', text: 'Telefonunuzun pil ayarlarında bu uygulamanın arka planda çalışmasına izin verin.' }
      ]
    },
    {
      id: 'screen',
      title: 'Kilit Ekranı ve Siyah Ekran',
      only: 'app',
      items: [
        { label: 'Başlatma', text: 'Tesbihat sayfasında “{lockscreenZikr}” düğmesine dokunun. Zikrin adı, sayısı ve ilerlemesi kilit ekranında görünür; oradan sayabilir ve sıradaki zikre geçebilirsiniz.' },
        { label: 'Ekran kapalıyken', text: 'Ayarlar’da üç seçenek vardır: {screenAod}, {screenBlack} veya {screenLock}.' },
        { label: '{screenBlack}', text: 'Telefonun ekranı kapanınca zikir, siyah zeminde büyük rakamlarla görünür. Parlaklığı telefonunuzunkine uyar. Bunun için “üstte gösterme” izni gerekir.' },
        { label: 'Telefonun uyuması', text: '2 dakika saymazsanız telefon uyur. Güç tuşuna bastığınızda zikir kaldığı yerden görünür. Süreli zikirde ekran, süre dolana kadar açık kalır.' },
        { label: 'Ne zaman görünmez', text: '“Kapat”a bastığınızda ya da 30 dakika saymadığınızda. Tesbihat sayfasına yeniden girince veya kilit ekranındaki bildirime dokununca geri gelir. Tesbihat tamamlanınca kendiliğinden kapanır.' }
      ]
    },
    {
      id: 'volume',
      title: 'Ses Tuşlarıyla Sayma',
      only: 'app',
      items: [
        { label: 'Sayma', text: 'Her basış bir sayar. Tuşu basılı tutmak da tek sayılır.' },
        { label: 'Cepte ve ekran kapalıyken', text: 'Kilit ekranı zikri açıkken “{lockscreenVolumeKeys}” ayarıyla ekrana bakmadan sayabilirsiniz. Yüzen sayacın ses tuşu ayarı ayrıdır.' },
        { label: 'Telefonun sesi', text: 'Zikir sürerken ses tuşları telefonun sesini değiştirmez; zikri kapatınca eski hâline döner.' },
        { label: 'Okuma adımları', text: 'Kur’an-ı Kerim okunan adımlar ses tuşuyla tamamlanmaz; okuduktan sonra siz geçersiniz.' }
      ]
    },
    {
      id: 'floating',
      title: 'Yüzen Sayaç',
      only: 'app',
      items: [
        { label: 'Açma', text: 'Tesbihat sayfasındaki “{floatingOpen}” düğmesi, sayacı diğer uygulamaların üstünde gösterir. İlk seferde “üstte gösterme” izni istenir.' },
        { label: 'Kullanma', text: 'Dokununca sayar, sürükleyince yer değiştirir. Üzerindeki düğmelerle sıradaki zikre geçebilir veya sayacı kapatabilirsiniz.' },
        { label: 'Görünüm', text: 'Biçimini, arka planını, yazı rengini ve opaklığını Ayarlar’dan ayrı ayrı seçersiniz.' }
      ]
    },
    {
      id: 'widgets',
      title: 'Ana Ekran Widget’ları',
      only: 'app',
      items: [
        { label: 'Ekleme', text: 'Ayarlar’da “{widgetDesign}” düğmesine dokunun. Arka plan, yazı rengi, yazı tipi, boyut ve opaklık birbirinden bağımsızdır.' },
        { label: 'Boyut', text: 'Ana ekranda widget’a uzun basıp kenarından çekin; yazılar yeni boyuta uyar.' },
        { label: '{widgetPrayer}, {widgetNext}', text: 'Tasarım ekranındaki “Ek vakitler” bölümünden gün doğumu ve kuşluk vaktini ekleyebilirsiniz.' },
        { label: '{widgetAyah}', text: 'Arapçası, okunuşu ve mealinden hangilerini göreceğinizi ve ne sıklıkta değişeceğini siz seçersiniz. Dokununca ayetin bulunduğu sayfa açılır. İlk eklemede internet gerekir.' },
        { label: '{widgetTasks}', text: 'Kutucukları ana ekrandan işaretleyebilirsiniz; uygulamadaki listeyle birlikte değişir.' }
      ]
    },
    {
      id: 'settings',
      title: 'Ayarlar',
      items: [
        { label: 'Konum', text: 'Şehrinizi arayabilir veya konum düğmesiyle bulunduğunuz yeri seçebilirsiniz.' },
        { label: 'Dil, tema ve yazı boyutu', text: 'Türkçe, İngilizce ve Almanca; aydınlık, karanlık ve otomatik tema; istediğiniz yazı boyutu.' },
        { label: 'Güncelleme', text: 'Yeni sürüm çıkınca uygulama haber verir. “{checkForUpdate}” ile kendiniz de bakabilirsiniz.', only: 'app' },
        { label: 'Telefona ekleme', text: 'Tarayıcı menüsündeki “Ana ekrana ekle” ile siteyi uygulama gibi kullanabilirsiniz.', only: 'web' },
        { label: 'Bildirimler', text: 'İzin verirseniz site açıkken öğle, ikindi, akşam ve yatsıdan 30 dakika önce haber verilir. Site kapalıyken bildirim gelmez.', only: 'web' },
        { label: '{resetAllData}', text: 'Bütün sayılarınızı, zikirlerinizi ve ayarlarınızı siler. Geri alınamaz.' }
      ]
    }
  ],
  en: [
    {
      id: 'times',
      title: 'Prayer Times',
      items: [
        { label: 'Time remaining', text: 'The green card shows the time left until the next prayer and the location you chose.' },
        { label: 'Calculation', text: 'Times are calculated on your phone, with no internet needed. Choosing Standard or Hanafi changes only Asr.' },
        { label: 'Tahajjud and disliked times', text: 'Calculated afresh each day for where you are.' },
        { label: 'Minute differences', text: 'If your local calendar differs, add or subtract minutes for each prayer under “{timeAdjustments}” in Settings.' }
      ]
    },
    {
      id: 'zikr',
      title: 'Dhikr',
      items: [
        { label: 'Dhikr for the time', text: 'Opening the page shows the list for the current time of day. If you pick another list, it stays until the next prayer time. You can turn this off with “{autoZikr}” in Settings.' },
        { label: 'Counting', text: 'Tap the large circle to count. Counted dhikr moves on by itself when complete; for readings and timed steps, you decide when to move on.' },
        { label: 'Timed dhikr', text: 'You are told when the time is up. The next dhikr begins when you are ready.' },
        { label: '{personalZikr}', text: 'Use “{addZikr}” to add your own counted, unlimited or timed dhikr.' },
        { label: 'Starting over', text: '“{reset}” restarts only the dhikr you are on; “{resetTime}” restarts the whole list for that time.' }
      ]
    },
    {
      id: 'quran',
      title: 'The Noble Quran',
      items: [
        { label: 'Reading', text: 'The Noble Quran opens at the page you last had open, in Arabic with transliteration and translation. Use the arrows to move between pages, or refresh for another page.' },
        { label: 'Reading offline', text: '“{downloadFull}” in Settings saves all 604 pages to your phone.' }
      ]
    },
    {
      id: 'reminders',
      title: 'Prayer Reminders',
      only: 'app',
      items: [
        { label: 'Setting up', text: 'Under “{remindersTitle}” in Settings, choose separately for each prayer: at prayer time, or 5 to 90 minutes before.' },
        { label: 'Sound and vibration', text: 'Pick a sound and turn vibration on or off. “{reminderTest}” lets you hear it first.' },
        { label: 'When the app is closed', text: 'Reminders still arrive. There is no sound while your phone is on silent.' },
        { label: 'If one arrives late', text: 'Allow this app to run in the background in your phone’s battery settings.' }
      ]
    },
    {
      id: 'screen',
      title: 'Lock Screen and Black Screen',
      only: 'app',
      items: [
        { label: 'Starting', text: 'Tap “{lockscreenZikr}” on the Dhikr page. The name, count and progress appear on your lock screen, where you can count and move to the next dhikr.' },
        { label: 'While the screen is off', text: 'Settings offers three choices: {screenAod}, {screenBlack} or {screenLock}.' },
        { label: '{screenBlack}', text: 'When your phone’s screen turns off, the dhikr appears in large numbers on black. It follows your phone’s brightness. It needs permission to display over other apps.' },
        { label: 'When the phone sleeps', text: 'After 2 minutes without counting, the phone goes to sleep. Press the power button and the dhikr continues where you left off. During timed dhikr the screen stays on until the time is up.' },
        { label: 'When it stays away', text: 'After you press “Close”, or after 30 minutes without counting. It returns when you open the Dhikr page again or tap the notification on the lock screen. It closes by itself when the dhikr is complete.' }
      ]
    },
    {
      id: 'volume',
      title: 'Counting with the Volume Keys',
      only: 'app',
      items: [
        { label: 'Counting', text: 'Each press counts one. Holding the key also counts as one.' },
        { label: 'In your pocket or with the screen off', text: 'With lock screen dhikr on, “{lockscreenVolumeKeys}” lets you count without looking. The floating counter has its own volume key setting.' },
        { label: 'Phone volume', text: 'The volume keys do not change the sound while dhikr is running. They return to normal when you close it.' },
        { label: 'Reading steps', text: 'Steps with a Quran reading are not completed by the volume keys; you move on after reading.' }
      ]
    },
    {
      id: 'floating',
      title: 'Floating Counter',
      only: 'app',
      items: [
        { label: 'Opening', text: '“{floatingOpen}” on the Dhikr page keeps the counter above other apps. The first time, you are asked for permission to display over other apps.' },
        { label: 'Using it', text: 'Tap to count, drag to move. Its buttons take you to the next dhikr or close the counter.' },
        { label: 'Appearance', text: 'Choose its shape, background, text colour and opacity separately in Settings.' }
      ]
    },
    {
      id: 'widgets',
      title: 'Home Screen Widgets',
      only: 'app',
      items: [
        { label: 'Adding', text: 'Tap “{widgetDesign}” in Settings. Background, text colour, font, size and opacity are independent of each other.' },
        { label: 'Size', text: 'Press and hold the widget on your home screen and drag its edge; the text adapts to the new size.' },
        { label: '{widgetPrayer}, {widgetNext}', text: 'Add sunrise and Duha under “Extra times” on the design screen.' },
        { label: '{widgetAyah}', text: 'Choose whether to see the Arabic, transliteration and translation, and how often the verse changes. Tap to open its page. The first time needs internet.' },
        { label: '{widgetTasks}', text: 'Tick items off on your home screen; the list in the app changes with it.' }
      ]
    },
    {
      id: 'settings',
      title: 'Settings',
      items: [
        { label: 'Location', text: 'Search for your city, or use the location button to choose where you are.' },
        { label: 'Language, theme and text size', text: 'Turkish, English and German; light, dark and automatic themes; the text size you prefer.' },
        { label: 'Updates', text: 'The app tells you about new versions. You can also look yourself with “{checkForUpdate}”.', only: 'app' },
        { label: 'Adding to your phone', text: 'Use “Add to Home screen” in your browser menu to use the site like an app.', only: 'web' },
        { label: 'Notifications', text: 'If you allow them, you are told 30 minutes before Dhuhr, Asr, Maghrib and Isha while the site is open. Nothing arrives while it is closed.', only: 'web' },
        { label: '{resetAllData}', text: 'Deletes all your counts, dhikr and settings. This cannot be undone.' }
      ]
    }
  ],
  de: [
    {
      id: 'times',
      title: 'Gebetszeiten',
      items: [
        { label: 'Verbleibende Zeit', text: 'Im grünen Feld stehen die Zeit bis zum nächsten Gebet und Ihr gewählter Ort.' },
        { label: 'Berechnung', text: 'Die Zeiten werden ohne Internet auf Ihrem Handy berechnet. Standard oder Hanafi ändert nur das Nachmittagsgebet (Assr).' },
        { label: 'Tahajjud und Kerahat', text: 'Werden jeden Tag für Ihren Ort neu berechnet.' },
        { label: 'Abweichende Minuten', text: 'Weicht Ihr örtlicher Kalender ab, können Sie unter „{timeAdjustments}“ in den Einstellungen für jede Zeit Minuten hinzufügen oder abziehen.' }
      ]
    },
    {
      id: 'zikr',
      title: 'Dhikr',
      items: [
        { label: 'Dhikr zur Tageszeit', text: 'Beim Öffnen erscheint die Liste zur aktuellen Tageszeit. Wählen Sie eine andere, bleibt sie bis zur nächsten Gebetszeit. Mit „{autoZikr}“ in den Einstellungen lässt sich das abschalten.' },
        { label: 'Zählen', text: 'Tippen Sie auf den großen Kreis. Gezählter Dhikr geht nach dem letzten Mal von selbst weiter; bei Lesungen und Zeitschritten gehen Sie selbst weiter.' },
        { label: 'Dhikr mit Zeit', text: 'Ist die Zeit um, werden Sie benachrichtigt. Der nächste Dhikr beginnt, wenn Sie bereit sind.' },
        { label: '{personalZikr}', text: 'Mit „{addZikr}“ ergänzen Sie eigenen Dhikr: gezählt, unbegrenzt oder mit Zeit.' },
        { label: 'Neu beginnen', text: '„{reset}“ setzt nur den aktuellen Dhikr zurück, „{resetTime}“ die ganze Liste dieser Tageszeit.' }
      ]
    },
    {
      id: 'quran',
      title: 'Der edle Koran',
      items: [
        { label: 'Lesen', text: 'Der edle Koran öffnet sich auf der zuletzt aufgeschlagenen Seite, auf Arabisch, mit Umschrift und Übersetzung. Mit den Pfeilen blättern Sie, mit Aktualisieren öffnen Sie eine andere Seite.' },
        { label: 'Ohne Internet lesen', text: '„{downloadFull}“ in den Einstellungen speichert alle 604 Seiten auf Ihrem Handy.' }
      ]
    },
    {
      id: 'reminders',
      title: 'Gebetszeit-Erinnerung',
      only: 'app',
      items: [
        { label: 'Einrichten', text: 'Unter „{remindersTitle}“ in den Einstellungen wählen Sie für jede Zeit einzeln: zur Gebetszeit oder 5 bis 90 Minuten vorher.' },
        { label: 'Ton und Vibration', text: 'Wählen Sie einen Ton und schalten Sie die Vibration ein oder aus. Mit „{reminderTest}“ hören Sie ihn vorab.' },
        { label: 'Bei geschlossener App', text: 'Die Erinnerung kommt trotzdem. Ist das Handy lautlos, ertönt kein Ton.' },
        { label: 'Wenn sie zu spät kommt', text: 'Erlauben Sie dieser App in den Akku-Einstellungen Ihres Handys, im Hintergrund zu arbeiten.' }
      ]
    },
    {
      id: 'screen',
      title: 'Sperrbildschirm und schwarzer Bildschirm',
      only: 'app',
      items: [
        { label: 'Starten', text: 'Tippen Sie auf der Dhikr-Seite auf „{lockscreenZikr}“. Name, Zahl und Fortschritt erscheinen auf dem Sperrbildschirm; dort können Sie zählen und zum nächsten Dhikr wechseln.' },
        { label: 'Bei ausgeschaltetem Display', text: 'In den Einstellungen gibt es drei Möglichkeiten: {screenAod}, {screenBlack} oder {screenLock}.' },
        { label: '{screenBlack}', text: 'Geht das Display aus, erscheint der Dhikr in großen Zahlen auf Schwarz. Er folgt der Helligkeit Ihres Handys. Dafür ist die Erlaubnis nötig, über anderen Apps zu erscheinen.' },
        { label: 'Wenn das Handy ruht', text: 'Zählen Sie 2 Minuten nicht, geht das Handy in den Ruhezustand. Mit der Ein/Aus-Taste geht es dort weiter, wo Sie waren. Bei Dhikr mit Zeit bleibt das Display an, bis die Zeit um ist.' },
        { label: 'Wann er nicht erscheint', text: 'Nach „Schließen“ oder wenn Sie 30 Minuten nicht gezählt haben. Er kommt zurück, wenn Sie die Dhikr-Seite wieder öffnen oder auf die Benachrichtigung tippen. Ist der Dhikr vollendet, schließt er von selbst.' }
      ]
    },
    {
      id: 'volume',
      title: 'Zählen mit den Lautstärketasten',
      only: 'app',
      items: [
        { label: 'Zählen', text: 'Jeder Druck zählt eins. Auch Gedrückthalten zählt nur einmal.' },
        { label: 'In der Tasche und bei dunklem Display', text: 'Läuft der Dhikr auf dem Sperrbildschirm, zählen Sie mit „{lockscreenVolumeKeys}“ ohne hinzusehen. Der schwebende Zähler hat dafür eine eigene Einstellung.' },
        { label: 'Lautstärke des Handys', text: 'Solange der Dhikr läuft, ändern die Tasten die Lautstärke nicht. Nach dem Beenden ist alles wie zuvor.' },
        { label: 'Leseschritte', text: 'Schritte mit einer Koranlesung werden nicht über die Tasten abgeschlossen; nach dem Lesen gehen Sie selbst weiter.' }
      ]
    },
    {
      id: 'floating',
      title: 'Schwebender Zähler',
      only: 'app',
      items: [
        { label: 'Öffnen', text: '„{floatingOpen}“ auf der Dhikr-Seite zeigt den Zähler über anderen Apps. Beim ersten Mal wird nach der Erlaubnis dafür gefragt.' },
        { label: 'Verwenden', text: 'Tippen zählt, Ziehen verschiebt. Mit den Tasten darauf wechseln Sie zum nächsten Dhikr oder schließen den Zähler.' },
        { label: 'Aussehen', text: 'Form, Hintergrund, Schriftfarbe und Deckkraft wählen Sie einzeln in den Einstellungen.' }
      ]
    },
    {
      id: 'widgets',
      title: 'Widgets auf dem Startbildschirm',
      only: 'app',
      items: [
        { label: 'Hinzufügen', text: 'Tippen Sie in den Einstellungen auf „{widgetDesign}“. Hintergrund, Schriftfarbe, Schriftart, Größe und Deckkraft sind voneinander unabhängig.' },
        { label: 'Größe', text: 'Halten Sie das Widget gedrückt und ziehen Sie am Rand; die Schrift passt sich an.' },
        { label: '{widgetPrayer}, {widgetNext}', text: 'Unter „Weitere Zeiten“ im Gestaltungsbildschirm ergänzen Sie Sonnenaufgang und Duha.' },
        { label: '{widgetAyah}', text: 'Sie bestimmen, ob Arabisch, Umschrift und Übersetzung erscheinen und wie oft der Vers wechselt. Antippen öffnet die Seite. Beim ersten Mal ist Internet nötig.' },
        { label: '{widgetTasks}', text: 'Haken Sie Aufgaben direkt auf dem Startbildschirm ab; die Liste in der App ändert sich mit.' }
      ]
    },
    {
      id: 'settings',
      title: 'Einstellungen',
      items: [
        { label: 'Ort', text: 'Suchen Sie Ihre Stadt oder wählen Sie mit der Standorttaste Ihren aktuellen Ort.' },
        { label: 'Sprache, Design und Schriftgröße', text: 'Türkisch, Englisch und Deutsch; helles, dunkles und automatisches Design; die Schriftgröße, die Ihnen angenehm ist.' },
        { label: 'Aktualisierung', text: 'Die App meldet neue Versionen. Mit „{checkForUpdate}“ können Sie auch selbst nachsehen.', only: 'app' },
        { label: 'Zum Handy hinzufügen', text: 'Über „Zum Startbildschirm hinzufügen“ im Browsermenü nutzen Sie die Seite wie eine App.', only: 'web' },
        { label: 'Benachrichtigungen', text: 'Mit Ihrer Erlaubnis werden Sie 30 Minuten vor Dhuhur, Assr, Maghrib und Ischa benachrichtigt, solange die Seite offen ist. Ist sie geschlossen, kommt nichts.', only: 'web' },
        { label: '{resetAllData}', text: 'Löscht alle Zahlen, Dhikr und Einstellungen. Das lässt sich nicht rückgängig machen.' }
      ]
    }
  ]
};
