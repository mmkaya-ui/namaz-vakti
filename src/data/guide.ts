import type { Lang } from '@/types';

export type GuideId =
  | 'times'
  | 'calendar'
  | 'qibla'
  | 'zikr'
  | 'quran'
  | 'reminders'
  | 'watch'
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
        { label: 'Vakt-i İcabet ve kerahat', text: 'Bulunduğunuz yere ve güne göre her gün yeniden hesaplanır. Kerahatin kaç dakika süreceğini Ayarlar’daki “{kerahatSettings}” bölümünden değiştirebilirsiniz.' },
        { label: 'Dakika farkı', text: 'Yaşadığınız yerin takvimiyle fark görürseniz Ayarlar’daki “{timeAdjustments}” bölümünden her vakte dakika ekleyip çıkarabilirsiniz.' }
      ]
    },
    {
      id: 'calendar',
      title: 'Takvim ve Ramazan',
      items: [
        { label: 'Açma', text: 'Vakitler sayfasındaki tarih satırına dokunun.' },
        { label: '{calTable}', text: 'Ramazan’da bütün ayın imsak ve iftarı, diğer zamanlarda içinde bulunduğunuz ayın vakitleri yer alır.' },
        { label: '{calMonth}', text: 'Her günün altında hicri günü yazar. Bir güne dokununca o günün vakitleri açılır.' },
        { label: '{calDays}', text: 'Kandiller, Ramazan ve bayramlar, kaç gün kaldığıyla birlikte sıralanır. 2027 sonuna kadar Diyanet takvimi esas alınır, sonrası tahminidir.' },
        { label: 'Ramazan’da', text: 'Vakitler sayfasında gündüz iftara, gece imsaka kalan süre görünür.' }
      ]
    },
    {
      id: 'qibla',
      title: 'Kıble',
      items: [
        { label: 'Açma', text: 'Vakitler sayfasındaki “{qiblaTitle}” satırına dokunun. Konumunuz Ayarlar’da seçtiğiniz yerdir.' },
        { label: '{qiblaCompass}', text: 'Telefonu düz tutun, yazan yöne dönün. Ortadaki nokta halkanın içindeyse telefon düzdür; kalan eğimi uygulama hesaptan çıkarır. Metal, mıknatıslı kılıf ve araba pusulayı şaşırtır; ekran bunu fark ederse uyarır. Uygulamada “{qiblaTurnStart}” düğmesiyle yerinizde bir tur dönün: telefonun ve kılıfın kendi etkisi hesaptan çıkar, çevredeki metalin etkisi kalır.' },
        { label: '{qiblaSun}', text: 'Kamera gündüz güneşi, gece ayı bulur ve yönü saatten hesaplar. Ekrana bakın, güneşe değil. Görüntü telefonunuzdan çıkmaz.' },
        { label: '{qiblaShadow}', text: 'Telefonu düz bir yere koyun, kalemi ortadaki noktaya dik tutun. Gölgesi çizgiye gelene kadar telefonu çevirin. Zemin biraz eğikse uygulama bunu hesaba katar.' },
        { label: '{qiblaMap}', text: 'Haritada yerinizi, sonra dışarıda gördüğünüz bir yeri (cami, kule) seçin. Telefonu oraya doğrultun ya da “{qiblaAimCamera}” ile çizgiyi o yerin üstüne getirin; uygulama kıbleye kadar sizi döndürür. Aynı yerde bir dahaki sefere yalnız doğrultmak yeter. Pusula kullanılmaz, internet gerekir.' },
        { label: '{qiblaTips}', text: 'Üstteki ampul düğmesi, açık olan yöntemde en doğru sonucu nasıl alacağınızı anlatır.' },
        { label: 'Seçenekler', text: 'Sağ üstteki düğmeyle yöntemleri açıp kapatır, hangisinin önce geleceğini seçersiniz.' }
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
        { label: 'Okuma', text: 'Kur’an-ı Kerim, en son açtığınız sayfadan Arapçası, okunuşu ve mealiyle devam eder. Oklarla veya sayfayı sağa sola kaydırarak gezinir, yenile düğmesiyle başka bir sayfa açarsınız.' },
        { label: 'İnternetsiz okuma', text: 'Ayarlar’daki “{downloadFull}” ile 604 sayfanın tamamı telefonunuza kaydedilir.' }
      ]
    },
    {
      id: 'reminders',
      title: 'Vakit Hatırlatması',
      only: 'app',
      items: [
        { label: 'Kurma', text: 'Ayarlar’daki “{remindersTitle}” bölümünde her vakit için ayrı seçim yaparsınız: vakit girince ya da 5 ile 90 dakika önce.' },
        { label: 'Ramazan ve mübarek günler', text: 'Sahur için imsaktan önce, iftar için akşamdan önce veya vaktinde uyarı kurabilirsiniz; ikisi de yalnızca Ramazan’da çalışır. Kandil ve bayramlar bir gün önce akşam ya da o günün sabahı haber verilir.' },
        { label: 'Ses ve titreşim', text: 'Sesi seçer, titreşimi açıp kapatırsınız. “{reminderTest}” ile nasıl duyulacağını önceden dinleyebilirsiniz.' },
        { label: 'Uygulama kapalıyken', text: 'Hatırlatma yine gelir. Telefonunuz sessizdeyse ses çıkmaz.' },
        { label: 'Geç gelirse', text: 'Telefonunuzun pil ayarlarında bu uygulamanın arka planda çalışmasına izin verin.' }
      ]
    },
    {
      id: 'watch',
      title: 'Saat',
      only: 'app',
      items: [
        { label: 'Bağlanma', text: 'Saatinizde Namaz ve Zikir yüklüyse vakitler, konum ve dil telefondan kendiliğinden gelir. İlk seferde telefon yakında olsun; sonra saat tek başına da gösterir.' },
        { label: 'Gezinme', text: 'Ana ekranda sola kaydırınca takvim, sağa kaydırınca bütün vakitler, yukarı kaydırınca kıble, aşağı kaydırınca zikir sayacı açılır.' },
        { label: 'Kadran', text: 'Altı görünüm ve beş renk vardır. Kadrana basılı tutup düzenlemeyi açın. Kadrana dokununca uygulama açılır. Vakitleri başka bir kadrana da element olarak ekleyebilirsiniz.' },
        { label: 'Alarm', text: 'Saatteki zil düğmesinden her vakit için ayrı kurulur. İlk kurulumda telefondaki hatırlatmalarınız alınır; sonra saat kendi seçimini tutar. Bir alarm yalnız sıradaki sefer için atlanabilir. Çalan alarm saatin tuşuna basınca susar; kaç kez çalacağını listenin sonundaki “Çalma süresi” belirler.' },
        { label: 'Takvim', text: 'Hicri günler büyük, miladi günler altında küçüktür. Bir güne dokununca o günün vakitleri açılır.' },
        { label: 'Zikir', text: 'Ekranın her yerine dokunarak veya tekerleği çevirerek sayılır. Sayı, siz sıfırlayana kadar saklanır.' },
        { label: 'Kıble', text: 'Saati yatay tutup yazan yöne dönün. Gündüz güneş düğmesi pusuladan daha doğru sonuç verir.' }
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
        { label: '{widgetClock}', text: 'Saate dokununca telefonunuzun saat uygulaması, miladi tarihe dokununca telefonunuzun takvimi, hicri tarihe dokununca buradaki takvim, kalan süreye dokununca vakitler açılır. Tek hücreye kadar küçülür.' },
        { label: '{widgetCalendar}, {ramadanTitle}', text: 'Tasarım ekranındaki “Görünüm” bölümünden birini seçersiniz. “Boyuta göre” seçiliyse widget büyüdükçe daha çok bilgi gösterir.' },
        { label: '{widgetAyah}', text: 'Arapçası, okunuşu ve mealinden hangilerini göreceğinizi ve ne sıklıkta değişeceğini siz seçersiniz. Dokununca ayetin bulunduğu sayfa açılır. İlk eklemede internet gerekir.' },
        { label: '{widgetTasks}', text: 'Kutucukları ana ekrandan işaretleyebilirsiniz; uygulamadaki listeyle birlikte değişir.' }
      ]
    },
    {
      id: 'settings',
      title: 'Ayarlar',
      items: [
        { label: 'Konum', text: 'Şehrinizi arayabilir veya konum düğmesiyle bulunduğunuz yeri seçebilirsiniz.' },
        { label: 'Yolculukta', text: 'Yerinizi konum düğmesiyle bulduysanız uygulamayı açtığınızda yeniden bakılır; başka bir yere gittiyseniz vakitler, widget’lar ve saatiniz ona göre değişir. Elle seçtiğiniz şehir değişmez.', only: 'app' },
        { label: 'Dil, tema ve yazı boyutu', text: 'Türkçe, İngilizce ve Almanca; aydınlık, karanlık ve otomatik tema; istediğiniz yazı boyutu.' },
        { label: 'Güncelleme', text: 'Siteden kurduysanız yeni sürüm çıkınca uygulama haber verir. Google Play’den kurduysanız güncelleme oradan gelir.', only: 'app' },
        { label: 'Telefona ekleme', text: 'Tarayıcı menüsündeki “Ana ekrana ekle” ile siteyi uygulama gibi kullanabilirsiniz.', only: 'web' },
        { label: 'Bildirimler', text: 'İzin verirseniz site açıkken öğle, ikindi, akşam ve yatsıdan 30 dakika önce haber verilir. Site kapalıyken bildirim gelmez.', only: 'web' },
        { label: '{backupTitle}', text: '“{backupSave}” kişisel zikirlerinizi, sayılarınızı ve ayarlarınızı bir dosyaya yazar. Yeni telefonda “{backupRestore}” ile o dosyayı seçersiniz. Kur’an sayfaları yedeğe girmez, yeniden indirilir.' },
        { label: '{resetAllData}', text: 'Bütün sayılarınızı, zikirlerinizi ve ayarlarınızı siler. Yalnızca yedeğiniz varsa geri getirebilirsiniz.' }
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
        { label: 'Tahajjud and disliked times', text: 'Calculated afresh each day for where you are. You can change how long the disliked times last under “{kerahatSettings}” in Settings.' },
        { label: 'Minute differences', text: 'If your local calendar differs, add or subtract minutes for each prayer under “{timeAdjustments}” in Settings.' }
      ]
    },
    {
      id: 'calendar',
      title: 'Calendar and Ramadan',
      items: [
        { label: 'Opening it', text: 'Tap the date row on the Times page.' },
        { label: '{calTable}', text: 'In Ramadan, Fajr and iftar for the whole month; at other times, the current month’s prayer times.' },
        { label: '{calMonth}', text: 'The Hijri day is written under each date. Tap a day to see its prayer times.' },
        { label: '{calDays}', text: 'Blessed nights, Ramadan and the Eids, with the days left. Dates follow the Diyanet calendar until the end of 2027 and are estimates after that.' },
        { label: 'In Ramadan', text: 'The Times page shows the time left until iftar by day and until Fajr by night.' }
      ]
    },
    {
      id: 'qibla',
      title: 'Qibla',
      items: [
        { label: 'Opening it', text: 'Tap the “{qiblaTitle}” row on the Times page. It uses the location chosen in Settings.' },
        { label: '{qiblaCompass}', text: 'Hold the phone flat and turn as shown. The phone is level when the dot in the middle is inside the ring; the app corrects for any tilt that remains. Metal, magnetic cases and cars disturb the compass; the screen warns you when it notices this. In the app, tap “{qiblaTurnStart}” and turn once on the spot: the effect of the phone and its case is removed, the effect of metal around you is not.' },
        { label: '{qiblaSun}', text: 'The camera finds the sun by day and the moon by night, and works out the direction from the time. Look at the screen, not at the sun. The picture stays on your phone.' },
        { label: '{qiblaShadow}', text: 'Lay the phone on a level surface and hold a pen upright on the centre dot. Turn the phone until the shadow lies on the line. If the surface slopes a little, the app allows for it.' },
        { label: '{qiblaMap}', text: 'Choose your place on the map, then a place you can see outside (a mosque, a tower). Point the phone at it, or use “{qiblaAimCamera}” and put the line on that place; the app guides you round to the qibla. Next time in the same place you only need to point. No compass is used; internet is needed.' },
        { label: '{qiblaTips}', text: 'The light bulb at the top explains how to get the best result with the method you are using.' },
        { label: 'Options', text: 'The button at the top right turns methods on and off and chooses which one opens first.' }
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
        { label: 'Reading', text: 'The Noble Quran opens at the page you last had open, in Arabic with transliteration and translation. Use the arrows or swipe left and right to move between pages, or refresh for another page.' },
        { label: 'Reading offline', text: '“{downloadFull}” in Settings saves all 604 pages to your phone.' }
      ]
    },
    {
      id: 'reminders',
      title: 'Prayer Reminders',
      only: 'app',
      items: [
        { label: 'Setting up', text: 'Under “{remindersTitle}” in Settings, choose separately for each prayer: at prayer time, or 5 to 90 minutes before.' },
        { label: 'Ramadan and blessed days', text: 'Set an alert before Fajr for suhoor, and before or at Maghrib for iftar; both work only in Ramadan. Blessed nights and Eids are announced the evening before or that morning.' },
        { label: 'Sound and vibration', text: 'Pick a sound and turn vibration on or off. “{reminderTest}” lets you hear it first.' },
        { label: 'When the app is closed', text: 'Reminders still arrive. There is no sound while your phone is on silent.' },
        { label: 'If one arrives late', text: 'Allow this app to run in the background in your phone’s battery settings.' }
      ]
    },
    {
      id: 'watch',
      title: 'Watch',
      only: 'app',
      items: [
        { label: 'Connecting', text: 'If Namaz ve Zikir is installed on your watch, times, location and language arrive from the phone by themselves. Keep the phone nearby the first time; after that the watch works on its own.' },
        { label: 'Moving around', text: 'On the main screen swipe left for the calendar, right for all times, up for the qibla and down for the dhikr counter.' },
        { label: 'Watch face', text: 'There are six looks and five colours. Press and hold the face to edit it. Tap the face to open the app. You can also add the times to any other face as a complication.' },
        { label: 'Alarm', text: 'Set one for each prayer with the bell button on the watch. Your phone reminders are copied the first time; after that the watch keeps its own choices. You can also skip an alarm just once. Pressing the watch button silences a ringing alarm; “Alarm length” at the end of the list sets how many times it rings.' },
        { label: 'Calendar', text: 'Hijri days are large, with the Gregorian day small below. Tap a day to see its times.' },
        { label: 'Dhikr', text: 'Tap anywhere on the screen or turn the crown to count. The count is kept until you reset it.' },
        { label: 'Qibla', text: 'Hold the watch flat and turn as shown. By day, the sun button is more accurate than the compass.' }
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
        { label: '{widgetClock}', text: 'Tapping the clock opens your phone’s clock app, the Gregorian date your phone’s calendar, the Hijri date the calendar here, and the time left the prayer times. It shrinks down to one cell.' },
        { label: '{widgetCalendar}, {ramadanTitle}', text: 'Pick a style under “Look” on the design screen. With “By size”, the widget shows more as it grows.' },
        { label: '{widgetAyah}', text: 'Choose whether to see the Arabic, transliteration and translation, and how often the verse changes. Tap to open its page. The first time needs internet.' },
        { label: '{widgetTasks}', text: 'Tick items off on your home screen; the list in the app changes with it.' }
      ]
    },
    {
      id: 'settings',
      title: 'Settings',
      items: [
        { label: 'Location', text: 'Search for your city, or use the location button to choose where you are.' },
        { label: 'When travelling', text: 'If you found your place with the location button, the app checks it again when you open it; if you have moved, the times, the widgets and your watch change with it. A city you chose by hand stays as it is.', only: 'app' },
        { label: 'Language, theme and text size', text: 'Turkish, English and German; light, dark and automatic themes; the text size you prefer.' },
        { label: 'Updates', text: 'If you installed from the website, the app tells you about new versions. If you installed from Google Play, updates come from there.', only: 'app' },
        { label: 'Adding to your phone', text: 'Use “Add to Home screen” in your browser menu to use the site like an app.', only: 'web' },
        { label: 'Notifications', text: 'If you allow them, you are told 30 minutes before Dhuhr, Asr, Maghrib and Isha while the site is open. Nothing arrives while it is closed.', only: 'web' },
        { label: '{backupTitle}', text: '“{backupSave}” writes your personal dhikr, counts and settings to a file. On a new phone, choose that file with “{backupRestore}”. Quran pages are not included and are downloaded again.' },
        { label: '{resetAllData}', text: 'Deletes all your counts, dhikr and settings. You can get them back only from a backup.' }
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
        { label: 'Tahajjud und Kerahat', text: 'Werden jeden Tag für Ihren Ort neu berechnet. Wie lange die Kerahat-Zeiten dauern, ändern Sie unter „{kerahatSettings}“ in den Einstellungen.' },
        { label: 'Abweichende Minuten', text: 'Weicht Ihr örtlicher Kalender ab, können Sie unter „{timeAdjustments}“ in den Einstellungen für jede Zeit Minuten hinzufügen oder abziehen.' }
      ]
    },
    {
      id: 'calendar',
      title: 'Kalender und Ramadan',
      items: [
        { label: 'Öffnen', text: 'Tippen Sie auf der Seite Zeiten auf die Datumszeile.' },
        { label: '{calTable}', text: 'Im Ramadan Fadschr und Iftar für den ganzen Monat, sonst die Gebetszeiten des laufenden Monats.' },
        { label: '{calMonth}', text: 'Unter jedem Datum steht der Hidschri-Tag. Tippen Sie auf einen Tag, um seine Zeiten zu sehen.' },
        { label: '{calDays}', text: 'Gesegnete Nächte, Ramadan und Feste mit den verbleibenden Tagen. Bis Ende 2027 gilt der Diyanet-Kalender, danach sind die Daten geschätzt.' },
        { label: 'Im Ramadan', text: 'Die Seite Zeiten zeigt tagsüber die Zeit bis zum Iftar und nachts bis Fadschr.' }
      ]
    },
    {
      id: 'qibla',
      title: 'Qibla',
      items: [
        { label: 'Öffnen', text: 'Tippen Sie auf der Seite Zeiten auf die Zeile „{qiblaTitle}“. Es gilt der in den Einstellungen gewählte Ort.' },
        { label: '{qiblaCompass}', text: 'Halten Sie das Telefon flach und drehen Sie sich wie angezeigt. Es liegt gerade, wenn der Punkt in der Mitte im Ring ist; die restliche Neigung rechnet die App heraus. Metall, Magnethüllen und Autos stören den Kompass; die Anzeige warnt, wenn sie das bemerkt. In der App tippen Sie auf „{qiblaTurnStart}“ und drehen sich einmal auf der Stelle: Der Einfluss von Handy und Hülle wird herausgerechnet, der von Metall in der Umgebung nicht.' },
        { label: '{qiblaSun}', text: 'Die Kamera findet tagsüber die Sonne und nachts den Mond und berechnet die Richtung aus der Uhrzeit. Schauen Sie auf den Bildschirm, nicht in die Sonne. Das Bild bleibt auf dem Telefon.' },
        { label: '{qiblaShadow}', text: 'Legen Sie das Telefon auf eine ebene Fläche und halten Sie einen Stift senkrecht auf den Mittelpunkt. Drehen Sie das Telefon, bis der Schatten auf der Linie liegt. Ist die Fläche etwas schräg, rechnet die App das ein.' },
        { label: '{qiblaMap}', text: 'Wählen Sie auf der Karte Ihren Standort und dann einen Ort, den Sie draußen sehen (Moschee, Turm). Richten Sie das Telefon dorthin oder legen Sie mit „{qiblaAimCamera}“ die Linie auf diesen Ort; die App führt Sie dann zur Qibla. Beim nächsten Mal am selben Ort genügt das Ausrichten. Ohne Kompass, Internet ist nötig.' },
        { label: '{qiblaTips}', text: 'Die Glühbirne oben erklärt, wie Sie mit der geöffneten Methode das beste Ergebnis bekommen.' },
        { label: 'Optionen', text: 'Mit der Taste oben rechts schalten Sie Methoden ein und aus und wählen, welche zuerst erscheint.' }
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
        { label: 'Lesen', text: 'Der edle Koran öffnet sich auf der zuletzt aufgeschlagenen Seite, auf Arabisch, mit Umschrift und Übersetzung. Mit den Pfeilen oder durch Wischen nach links und rechts blättern Sie, mit Aktualisieren öffnen Sie eine andere Seite.' },
        { label: 'Ohne Internet lesen', text: '„{downloadFull}“ in den Einstellungen speichert alle 604 Seiten auf Ihrem Handy.' }
      ]
    },
    {
      id: 'reminders',
      title: 'Gebetszeit-Erinnerung',
      only: 'app',
      items: [
        { label: 'Einrichten', text: 'Unter „{remindersTitle}“ in den Einstellungen wählen Sie für jede Zeit einzeln: zur Gebetszeit oder 5 bis 90 Minuten vorher.' },
        { label: 'Ramadan und gesegnete Tage', text: 'Für Suhur erinnert die App vor Fadschr, für Iftar vor oder zu Maghrib; beides nur im Ramadan. Gesegnete Nächte und Feste werden am Abend zuvor oder am selben Morgen gemeldet.' },
        { label: 'Ton und Vibration', text: 'Wählen Sie einen Ton und schalten Sie die Vibration ein oder aus. Mit „{reminderTest}“ hören Sie ihn vorab.' },
        { label: 'Bei geschlossener App', text: 'Die Erinnerung kommt trotzdem. Ist das Handy lautlos, ertönt kein Ton.' },
        { label: 'Wenn sie zu spät kommt', text: 'Erlauben Sie dieser App in den Akku-Einstellungen Ihres Handys, im Hintergrund zu arbeiten.' }
      ]
    },
    {
      id: 'watch',
      title: 'Uhr',
      only: 'app',
      items: [
        { label: 'Verbinden', text: 'Ist Namaz ve Zikir auf Ihrer Uhr installiert, kommen Zeiten, Standort und Sprache von selbst vom Handy. Beim ersten Mal muss das Handy in der Nähe sein; danach arbeitet die Uhr allein.' },
        { label: 'Bedienung', text: 'Auf der Startansicht nach links wischen zeigt den Kalender, nach rechts alle Zeiten, nach oben die Qibla und nach unten den Dhikr-Zähler.' },
        { label: 'Zifferblatt', text: 'Es gibt sechs Ansichten und fünf Farben. Halten Sie das Zifferblatt gedrückt, um es zu bearbeiten. Ein Tippen auf das Zifferblatt öffnet die App. Die Zeiten lassen sich auch in andere Zifferblätter einfügen.' },
        { label: 'Alarm', text: 'Mit der Glocke auf der Uhr stellen Sie ihn für jedes Gebet einzeln. Beim ersten Mal werden die Erinnerungen vom Handy übernommen; danach behält die Uhr ihre eigene Auswahl. Ein Alarm lässt sich auch nur einmal auslassen. Ein Druck auf die Uhrtaste stoppt den Wecker; wie oft er klingelt, bestimmt „Weckdauer“ am Ende der Liste.' },
        { label: 'Kalender', text: 'Hidschri-Tage stehen groß, der gregorianische Tag klein darunter. Tippen Sie auf einen Tag, um seine Zeiten zu sehen.' },
        { label: 'Dhikr', text: 'Tippen Sie irgendwo auf den Bildschirm oder drehen Sie die Krone, um zu zählen. Die Zahl bleibt, bis Sie sie zurücksetzen.' },
        { label: 'Qibla', text: 'Halten Sie die Uhr waagerecht und drehen Sie sich wie angezeigt. Tagsüber ist die Sonnen-Taste genauer als der Kompass.' }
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
        { label: '{widgetClock}', text: 'Antippen der Uhr öffnet die Uhr-App Ihres Handys, das gregorianische Datum den Kalender des Handys, das Hidschri-Datum den Kalender hier und die Restzeit die Gebetszeiten. Es lässt sich bis auf eine Zelle verkleinern.' },
        { label: '{widgetCalendar}, {ramadanTitle}', text: 'Wählen Sie im Gestaltungsbildschirm unter „Ansicht“ eine Form. Bei „Nach Größe“ zeigt das Widget mit wachsender Größe mehr.' },
        { label: '{widgetAyah}', text: 'Sie bestimmen, ob Arabisch, Umschrift und Übersetzung erscheinen und wie oft der Vers wechselt. Antippen öffnet die Seite. Beim ersten Mal ist Internet nötig.' },
        { label: '{widgetTasks}', text: 'Haken Sie Aufgaben direkt auf dem Startbildschirm ab; die Liste in der App ändert sich mit.' }
      ]
    },
    {
      id: 'settings',
      title: 'Einstellungen',
      items: [
        { label: 'Ort', text: 'Suchen Sie Ihre Stadt oder wählen Sie mit der Standorttaste Ihren aktuellen Ort.' },
        { label: 'Auf Reisen', text: 'Haben Sie Ihren Ort mit der Standorttaste gefunden, prüft die App ihn beim Öffnen erneut; sind Sie woanders, ändern sich Zeiten, Widgets und Ihre Uhr mit. Eine von Hand gewählte Stadt bleibt unverändert.', only: 'app' },
        { label: 'Sprache, Design und Schriftgröße', text: 'Türkisch, Englisch und Deutsch; helles, dunkles und automatisches Design; die Schriftgröße, die Ihnen angenehm ist.' },
        { label: 'Aktualisierung', text: 'Haben Sie die App von der Website, meldet sie neue Versionen. Aus Google Play kommen die Updates von dort.', only: 'app' },
        { label: 'Zum Handy hinzufügen', text: 'Über „Zum Startbildschirm hinzufügen“ im Browsermenü nutzen Sie die Seite wie eine App.', only: 'web' },
        { label: 'Benachrichtigungen', text: 'Mit Ihrer Erlaubnis werden Sie 30 Minuten vor Dhuhur, Assr, Maghrib und Ischa benachrichtigt, solange die Seite offen ist. Ist sie geschlossen, kommt nichts.', only: 'web' },
        { label: '{backupTitle}', text: '„{backupSave}“ schreibt Ihre persönlichen Dhikr, Zähler und Einstellungen in eine Datei. Auf einem neuen Handy wählen Sie diese mit „{backupRestore}“. Koranseiten sind nicht enthalten und werden neu geladen.' },
        { label: '{resetAllData}', text: 'Löscht alle Zahlen, Dhikr und Einstellungen. Nur mit einer Sicherung lassen sie sich wiederherstellen.' }
      ]
    }
  ]
};
