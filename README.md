<p align="center">
  <img src="public/icons/icon-192.png" width="96" alt="Namaz ve Zikir simgesi">
</p>

# Namaz ve Zikir

Namaz vakitleri, tesbihat ve Kur'an-ı Kerim okuma uygulaması. Tarayıcıda, Android telefonlarda ve Wear OS saatlerde çalışır; Türkçe, İngilizce ve Almanca kullanılabilir.

- **Site:** [namazvezikir.app](https://namazvezikir.app)
- **Android uygulaması:** [APK'yı indir](https://namazvezikir.app/downloads/namaz-ve-zikir.apk) (Android 5.1 ve üstü)
- **Saat uygulaması ve kadran:** Wear OS 3 ve üstü. Saat uygulaması Google Play'de kapalı test aşamasındadır; ikisi de henüz herkese açık değildir.
- **Gizlilik:** [namazvezikir.app/gizlilik.html](https://namazvezikir.app/gizlilik.html)

Ücretsizdir. Hesap açmak gerekmez; reklam ve izleme kodu yoktur. Sayılar ve ayarlar kullanıcının kendi cihazında saklanır.

*[English summary below](#english)*

## Özellikler

### Sitede ve uygulamada

- **Namaz vakitleri:** Cihazda hesaplanır, internet gerekmez. Diyanet dâhil altı hesaplama yöntemi, Standart veya Hanefi ikindi seçimi ve vakit başına dakika düzeltmesi vardır. Konumla bulunan yer, Android uygulaması her açıldığında yenilenir; elle seçilen şehir değişmez. Güneşin doğmadığı veya batmadığı kutup günlerinde, vakitlerin oluştuğu en yakın enlem kullanılır.
- **Takvim ve Ramazan:** Hicri ve miladi ay görünümü, mübarek günler ve aylık imsakiye. Ramazan'da iftara ve imsaka kalan süre gösterilir. 2026 ve 2027'nin hicri tarihleri Diyanet takvimindendir, sonrası hesapla bulunur.
- **Kıble:** Pusula, güneş (gece ay), gölge ve harita ile dört yöntem. Yön, Dünya'nın gerçek şekline (WGS84) göre hesaplanır. Pusula manyetik sapmaya göre düzeltilir, yerinde bir tur dönülerek ayarlanır, yakındaki metal fark edilince uyarılır. Haritada pusula kullanılmaz: görülen bir yer seçilir, telefon elle ya da kamerayla oraya doğrultulur, uygulama kıbleye döndürür. Telefonun eğimi hesaptan çıkarılır, su terazisi düz tutmaya yardım eder. Kamera görüntüsü telefondan çıkmaz.
- **Tesbihat:** Günün vaktine uyan liste kendiliğinden açılır. Sayılı, sınırsız veya süreli kişisel zikirler eklenebilir.
- **Kur'an-ı Kerim:** Arapçası, okunuşu ve mealiyle sayfa sayfa okunur. 604 sayfanın tamamı internetsiz okumak için indirilebilir.
- **Görünüm:** Aydınlık, karanlık ve otomatik tema, ayarlanabilir yazı boyutu.
- **Yedekleme:** Kişisel zikirler, sayılar ve ayarlar dosyaya kaydedilir, yeni telefonda geri yüklenir.
- **Kullanım kılavuzu:** Ayarlar'da, üç dilde.

### Yalnızca Android uygulamasında

- **Hatırlatmalar:** Vakit girince veya 5-90 dakika önce; Ramazan'da sahur ve iftar, yıl boyunca kandil ve bayramlar için. Ses ve titreşim seçilebilir, uygulama kapalıyken de gelir.
- **Kilit ekranında zikir:** Zikrin adı, sayısı ve ilerlemesi kilit ekranında görünür. İstenirse ekran kapanınca siyah zeminde büyük rakamlarla sürer.
- **Ses tuşlarıyla sayma:** Telefon cepteyken veya ekran kapalıyken de çalışır.
- **Yüzen sayaç:** Diğer uygulamaların üstünde durur; biçimi, rengi ve opaklığı ayarlanır.
- **Ana ekran widget'ları:** Namaz vakitleri, sıradaki vakit, Kur'an'dan bir ayet, günlük ödevler, Ramazan, hicri takvim ve saat. Boyutu, yazı tipi, renkleri ve opaklığı ayrı ayrı değiştirilebilir.

### Saatte (Wear OS)

- **Kadran:** Altı görünüm, beş renk; sıradaki vakit, kalan süre, hicri tarih. Wear OS 4 ve üstü ister. Vakitler başka kadranlara da element olarak eklenebilir.
- **Uygulama:** Bütün vakitler, hicri takvim, kıble, zikir sayacı ve her vakit için ayrı alarm. Alarmın kaç kez çalacağı seçilir, saatin tuşuyla susturulur ve bir alarm yalnız bir kez atlanabilir.
- **Bağlantı:** Vakitler, konum ve dil telefondan gelir; sonra saat tek başına da çalışır.

## Geliştirme

Gerekenler: Node.js 20 veya üstü. Android tarafı için ayrıca Android Studio ve JDK 17.

```bash
npm install
npm run dev        # geliştirme sunucusu
npm test           # birim testleri
npm run build      # tip denetimi ve yayın derlemesi (dist/)
```

Android:

```bash
npm run android:sync      # web ekranını derleyip Android projesine koyar
npm run android:test      # sanal telefonlarda deneme, sonuç: test-sonuclari/ozet.md
npm run android:publish   # imzalı telefon, saat ve Google Play paketlerini hazırlar
node scripts/watch-install.mjs   # saat uygulamasını ve kadranı kablosuz bağlı saate kurar
```

Windows'ta son üçü `telefon-testi.bat`, `yayin-apk.bat` ve `saate-kur.bat` ile de çalıştırılabilir. İmza dosyası ve şifresi depoda bulunmaz.

`main` dalına gönderilen her değişiklik Vercel üzerinden siteye yayınlanır. Yeni bir APK için sürüm numarası hem `package.json` hem `android/app/build.gradle` içinde artırılır, sürüm notları `scripts/release-notes.json` dosyasına yazılır. Saat uygulaması ve kadran sürüm numarasını telefondan alır.

### Klasörler

| Klasör | İçeriği |
| --- | --- |
| `src/` | Sitenin ve uygulamanın ekranları (React, TypeScript, Tailwind CSS) |
| `src/data/` | Üç dildeki metinler ve kullanım kılavuzu |
| `android/app/src/main/java/` | Android'e özgü bölümler (Kotlin): kilit ekranı, yüzen sayaç, hatırlatma, widget'lar |
| `android/app/src/androidTest/` | Sanal telefonda çalışan denemeler |
| `android/shared/` | Telefon ile saatin ortak kullandığı bölümler |
| `android/wear/` | Saat uygulaması (Compose for Wear OS) |
| `android/wearface/` | Kadran (Watch Face Format); `watchface.xml` dosyasını `kadran.py` üretir |
| `scripts/` | Deneme ve APK yayınlama betikleri |
| `public/downloads/` | Yayındaki APK, sürüm bilgisi ve lisans metinleri |

## Kaynaklar

- Vakit hesabı: [adhan](https://github.com/batoulapps/adhan-js)
- Kur'an-ı Kerim metni, okunuşu ve mealleri: [AlQuran Cloud](https://alquran.cloud)
- Yer arama ve kıble haritası: [Nominatim](https://nominatim.openstreetmap.org) ve [OpenStreetMap](https://www.openstreetmap.org/copyright), © OpenStreetMap katkıda bulunanlar
- Manyetik sapma: [World Magnetic Model](https://www.ncei.noaa.gov/products/world-magnetic-model) (NOAA NCEI ve British Geological Survey)
- Ayet widget'ının yazı tipi: [Amiri Quran](https://github.com/aliftype/amiri)

Vakitler hesaplamayla bulunur ve bulunduğunuz yerin resmî takviminden birkaç dakika farklı olabilir.

## Lisans

© 2025–2026 Mert Mercankaya (mmkaya-ui). Tüm hakları saklıdır.

Siteyi, uygulamaları ve kadranı kişisel olarak ücretsiz kullanabilir, resmî APK'yı değiştirmeden ve ücret almadan başkalarıyla paylaşabilirsiniz. Kaynak kodu kopyalamak, değiştirmek veya dağıtmak yazılı izin gerektirir. Geçerli metin: [LICENSE](LICENSE). Kullanılan bileşenlerin lisansları: [THIRD-PARTY-NOTICES.txt](THIRD-PARTY-NOTICES.txt).

Kur'an-ı Kerim'in metni, dualar ve zikirler üzerinde hiçbir hak iddia edilmez.

## English

**Namaz ve Zikir** is a free app for prayer times, dhikr and reading the Qur'an, available in Turkish, English and German. It runs [in the browser](https://namazvezikir.app) and as an [Android app](https://namazvezikir.app/downloads/namaz-ve-zikir.apk) (Android 5.1 or later). It includes a qibla finder (compass, sun, shadow and map), a Hijri calendar with holy days, a monthly timetable for Ramadan and backup to a file. Prayer times are calculated on the device, no account is needed, and there are no ads or trackers.

The Android app adds reminders for prayers, suhoor, iftar and holy days, dhikr on the lock screen, counting with the volume keys, a floating counter and home screen widgets. A Wear OS watch app and watch face show the times, Hijri calendar, qibla and prayer alarms on the wrist; the watch app is in closed testing on Google Play and neither is public yet.

Proprietary software, all rights reserved. Personal use is free, and the official APK may be shared unmodified and free of charge. Copying, modifying or distributing the source code requires written permission; see [LICENSE](LICENSE).
