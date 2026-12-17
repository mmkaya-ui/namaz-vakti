import type { ChecklistItem, Lang } from '@/types';

export interface HelpSection {
  title: string;
  items: { label?: string; text: string }[];
}

export const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  tr: {
    appName: 'Namaz ve Zikir',
    location: 'Konum',
    detectLocation: 'Bul',
    searchCity: 'Şehir...',
    prayerTimes: 'Namaz Vakitleri',
    tasbeeh: 'Tesbihat',
    quran: "Kur'an",
    settings: 'Ayarlar',
    times: 'Vakitler',
    calcMethod: 'Hesaplama Yöntemi',
    language: 'Dil',
    fajr: 'İmsak',
    sunrise: 'Güneş',
    dhuhr: 'Öğle',
    asr: 'İkindi',
    maghrib: 'Akşam',
    isha: 'Yatsı',
    midnight: 'Gece Yarısı',
    teheccud: 'Vakt-i İcabet',
    kerahatMorning: 'İşrak',
    kerahatNoon: 'İstiva',
    kerahatEvening: 'İsfirar',
    remaining: 'Kalan',
    loading: 'Yükleniyor...',
    error: 'Hata',
    morningZikr: 'Sabah',
    ikindiZikr: 'İkindi',
    nightZikr: 'Yatsı',
    ekZikr: 'Günlük',
    personalZikr: 'Kişisel',
    tapToCount: 'Dokun',
    completed: 'Tamamlandı',
    next: 'İleri',
    nextZikr: 'Sonraki',
    nextAyah: 'Sıradaki',
    reset: 'Sıfırla',
    resetTime: 'Başa Dön',
    areYouSure: 'Emin misin?',
    manualLocation: 'Konum',
    search: 'Ara',
    randomAyahs: "Kur'an'dan bir sayfa",
    turkishTrans: 'Okunuş',
    turkishMean: 'Meal',
    amenarresulu: 'Amenerrasulü',
    nextPrayer: 'Sıradaki Vakit',
    now: 'Şu an',
    bestTimeTeheccud: 'Gece namazı vakti',
    kerahatHeader: 'Kerahat',
    step: 'Adım',
    target: 'Hedef',
    loadContent: 'Yükle',
    loadBtn: 'Getir',
    readFirst10: 'Kehf (İlk 10)',
    readLast10: 'Kehf (Son 10)',
    read15Random: '1 Sayfa Oku',
    salavatAdam: 'Adem (a.s)',
    salavatIsa: 'İsa (a.s)',
    salavatMuhammed: 'Salavat-ı Şerife',
    salavatBedr: 'Bedir & Kehf Salavatı',
    tryAgain: 'Tekrar Dene',
    connectionError: 'Bağlantı Hatası',
    offlineNoData: 'Çevrimdışı içerik henüz indirilmemiş.',
    pageInfo: 'Sayfa',
    asrMethod: 'İkindi Yöntemi',
    standard: 'Standart',
    hanafi: 'Hanefi',
    timeAdjustments: 'Vakit Düzeltmeleri (dk)',
    save: 'Kaydet',
    enableNotifications: 'Bildirim İzni',
    notificationGranted: 'Bildirim İzni Verildi',
    notificationsUnsupported: 'Bu cihazda bildirimler desteklenmiyor.',
    notifications: 'Bildirimler',
    fontSize: 'Yazı Boyutu',
    resetStep: 'Sayacı Sıfırla',
    sound: 'Ses Efekti',
    vibration: 'Titreşim',
    wakeLock: 'Ekranı Açık Tut',
    autoZikr: 'Vaktin Tesbihatını Aç',
    autoZikrDesc: "Tesbihat'a geçince günün vaktine uyan liste açılır. Başka listeye geçersen o vakit boyunca seçimin kalır.",
    duha: 'Kuşluk',
    remindersTitle: 'Vakit Hatırlatması',
    reminderOff: 'Kapalı',
    reminderAtTime: 'Vakit girince',
    reminderBefore: '{n} dk önce',
    reminderSound: 'Ses',
    reminderVibrate: 'Titreşim',
    reminderTest: 'Dene',
    reminderNoPermission: 'Bildirim izni kapalı, hatırlatma gelmez.',
    openSettings: 'Ayarları aç',
    reminderHint: 'Uygulama kapalıyken de çalışır. Telefon sessizdeyse ses çıkmaz.',
    soundNey: 'Ney',
    soundKanun: 'Kanun',
    soundWater: 'Su damlaları',
    soundChime: 'Yumuşak tını',
    soundSystem: 'Telefonun bildirim sesi',
    soundNone: 'Sessiz',
    iosVibrationWarning: "iOS güvenlik kısıtlamaları nedeniyle iPhone'larda titreşim çalışmayabilir.",
    timeTarget: 'Süre',
    unlimited: 'Limitsiz',
    minTarget: 'Min',
    ekHeader: 'Günlük Ödevler',
    addZikr: 'Zikir Ekle',
    title: 'Başlık',
    type: 'Tür',
    fixedCount: 'Sayılı',
    timeBased: 'Süreli',
    timeMin: 'Süre + Min Sayı',
    minutes: 'Dakika',
    delete: 'Sil',
    back: 'Geri',
    emptyPersonal: 'Henüz kişisel zikir eklenmedi.',
    notifTimeLeftTemplate: '{prayer} vaktine 30 dk kaldı.',
    notifUnfinished: 'Tesbihat bitmedi.',
    zikrCompletedTemplate: '{mode} tesbihatı tamamlandı.',
    downloading: 'İndiriliyor...',
    downloadComplete: 'İndirme Tamamlandı',
    offlineReady: 'Çevrimdışı Hazır',
    offlineMode: 'ÇEVRİMDIŞI',
    help: 'Yardım & Hakkında',
    aboutTitle: 'Hakkında ve Kullanım',
    downloadFull: "Tüm Kur'an'ı İndir (Çevrimdışı)",
    downloadStepArabic: 'Arapça indiriliyor...',
    downloadStepTranslation: 'Meal indiriliyor...',
    downloadStepTranslit: 'Okunuş indiriliyor...',
    downloadStepSaving: 'Kaydediliyor...',
    resetAllData: 'Sıfırla (Tüm Veriler)',
    reload: 'Yenile',
    updateAvailable: 'Yeni güncelleme mevcut',
    updateNow: 'Güncelle',
    dismiss: 'Kapat',
    prevPage: 'Önceki sayfa',
    nextPage: 'Sonraki sayfa',
    randomPage: "Kur'an'dan başka bir sayfa",
    themeToggle: 'Tema değiştir',
    minRemainingHint: 'Minimum sayıya ulaşınca ve süre bitince tamamlanır',
    androidNativeFeatures: 'Android Özel Özellikler',
    volumeButtonZikr: 'Ses Tuşlarıyla Zikir (+1)',
    floatingActive: 'Yüzen Zikir Açık',
    floatingOpen: 'Yüzen Zikir',
    floatingPermissionHint:
      'Yüzen zikir ikonu için açılan ekrandan "Diğer uygulamaların üzerinde göster" iznini açıp geri dönün.',
    androidAppTitle: 'Android Uygulaması',
    androidAppDesc: 'Ses tuşlarıyla zikir ve ekran üstü yüzen sayaç için uygulamayı kurun.',
    androidAppInstallHint:
      'Doğrudan Android kurulum dosyası indirilir. İlk kurulumda tarayıcının "Yine de indir" ve "Bu kaynaktan izin ver" adımlarını onaylamanız yeterlidir.',
    latestApkVersion: 'En yeni sürüm: {version}',
    downloadApk: 'Uygulamayı İndir',
    downloadApkShort: 'İndir',
    themeTitle: 'Tema',
    themeLight: 'Aydınlık',
    themeDark: 'Karanlık',
    themeAuto: 'Otomatik',
    themeAutoDesc: 'Gündüz (Güneş: {sunrise}) aydınlık, akşam (Akşam: {maghrib}) OLED karanlık mod.',
    lockscreenZikr: 'Kilit Ekranı',
    lockscreenZikrActive: 'Kilit Ekranı Açık',
    lockscreenVolumeKeys: 'Kilitli / Cepte Ses Tuşuyla Zikir',
    lockscreenVolumeKeysHint: 'Kilit ekranı zikri açıkken ekran kapalıysa bile ses tuşları +1 artırır.',
    lockscreenPermissionHint: 'Kilit ekranı zikri için bildirim izni gereklidir.',
    openAppSettings: 'Kısıtlı Ayar İzni (Uygulama Bilgileri)',
    floatingRestrictedHelp:
      'Pixel / Android 13+ cihazda izin anahtarı kilitliyse yukarıya basıp sağ üstteki ⋮ menüsünden "Kısıtlı ayarlara izin ver"i açın.',
    appUpdateTitle: 'Uygulama Güncellemesi',
    checkForUpdate: 'Kontrol Et',
    checkingUpdate: 'Kontrol ediliyor...',
    appUpToDate: 'Uygulamanız güncel',
    newVersionAvailable: 'Yeni sürüm v{version} hazır',
    downloadingUpdate: 'İndiriliyor... %{pct}',
    installPermissionNeeded: 'Güncellemeyi kurmak için "Bu kaynaktan izin ver" ayarını açıp geri dönün.',
    openInstallPermission: 'Kurulum İzni Ver',
    updateCheckFailed: 'Güncelleme kontrol edilemedi',
    updateInstallFailed: 'İndirme başarısız oldu, tekrar deneyin',
    pullToRefresh: 'Yenilemek için çekin',
    releaseToRefresh: 'Yenilemek için bırakın',
    refreshing: 'Güncelleniyor...',
    refreshed: 'Güncel',
    freeCounter: 'Serbest sayaç',
    screenOffTitle: 'Ekran kapalıyken',
    screenAod: 'Her zaman açık ekran',
    screenAodDesc: 'Zikir, her zaman açık ekranda ve kilit ekranında canlı bildirim olarak görünür.',
    screenAodOld: 'Bu telefonda Android {v} var. Canlı bildirim Android 16 ile geliyor; şimdilik yalnızca kilit ekranında görünür.',
    screenBlack: 'Siyah ekran',
    screenBlackDesc: 'Ekran kapanınca büyük rakamlı siyah bir ekran açılır. Parlaklığı telefonunkine uyar: karanlıkta kısılır, aydınlıkta artar. Daha çok pil harcar.',
    screenLock: 'Yalnızca kilit ekranı',
    screenLockDesc: 'Ekran kapalıyken bir şey görünmez, ekranı açınca bildirim kilit ekranındadır.',
    tryIt: 'Dene',
    tryNeedsSession: 'Önce Tesbihat sekmesinde "Kilit Ekranı" ya da "Yüzen Zikir" düğmesine bas.',
    blackNeedsOverlay: 'Kendiliğinden açılması için "Diğer uygulamaların üzerinde göster" izni gerekir.',
    giveAccess: 'İzin ver',
    liveNotAllowed: 'Telefon bu uygulamanın canlı bildirimlerini kapatmış.',
    floatingTitle: 'Yüzen sayaç',
    floatingShape: 'Biçim',
    shapeRing: 'Halka',
    shapePill: 'Hap',
    shapePlain: 'Sade',
    floatingBg: 'Arka plan',
    floatingNumber: 'Sayı ve yazı',
    opacity: 'Opaklık',
    floatingVolumeKeys: 'Yüzen sayaç açıkken ses tuşuyla say',
    widgetsTitle: "Ana ekran widget'ları",
    widgetsDesc: 'Renkleri, yazı tipini, boyutu ve opaklığı seç, sonra ana ekrana ekle. Ekledikten sonra üzerine uzun basıp boyutunu değiştirebilirsin; yazılar yeni boyuta uyar.',
    widgetPrayer: 'Namaz Vakitleri',
    widgetNext: 'Şimdiki ve Sonraki Vakit',
    widgetAyah: "Kur'an'dan Bir Ayet",
    widgetTasks: 'Günlük Ödevler',
    widgetDesign: 'Tasarla ve ekle',
    widgetsPlaced: 'Ana ekranındakiler',
    widgetEdit: 'Düzenle',
    deviceTitle: 'Telefon durumu',
    deviceModel: 'Telefon',
    deviceLive: 'Canlı bildirim',
    devicePromoted: 'Şu an öne çıkarıldı',
    deviceVolume: 'Ses tuşu (ekran açık / kapalı)',
    deviceOverlay: 'Üstte gösterme izni',
    deviceNotif: 'Bildirim izni',
    deviceExact: 'Tam saatinde yenileme',
    yes: 'Var',
    no: 'Yok',
    liveUnsupported: 'Android 16 gerekir'
  },
  en: {
    appName: 'Prayer & Dhikr',
    location: 'Location',
    detectLocation: 'Find',
    searchCity: 'City...',
    prayerTimes: 'Times',
    tasbeeh: 'Dhikr',
    quran: 'Quran',
    settings: 'Settings',
    times: 'Times',
    calcMethod: 'Calculation Method',
    language: 'Language',
    fajr: 'Fajr',
    sunrise: 'Sunrise',
    dhuhr: 'Dhuhr',
    asr: 'Asr',
    maghrib: 'Maghrib',
    isha: 'Isha',
    midnight: 'Midnight',
    teheccud: 'Time of Acceptance',
    kerahatMorning: 'Ishraq',
    kerahatNoon: 'Istiwa',
    kerahatEvening: 'Isfirar',
    remaining: 'Left',
    loading: 'Loading...',
    error: 'Error',
    morningZikr: 'Morning',
    ikindiZikr: 'Asr',
    nightZikr: 'Night',
    ekZikr: 'Daily',
    personalZikr: 'Personal',
    tapToCount: 'Tap',
    completed: 'Completed',
    next: 'Next',
    nextZikr: 'Next',
    nextAyah: 'Next',
    reset: 'Reset',
    resetTime: 'Restart',
    areYouSure: 'Are you sure?',
    manualLocation: 'Loc',
    search: 'Search',
    randomAyahs: 'A page in Quran',
    turkishTrans: 'Transliteration',
    turkishMean: 'Meaning',
    amenarresulu: 'Amenarrasul',
    nextPrayer: 'Next Prayer',
    now: 'Now',
    bestTimeTeheccud: 'Night prayer time',
    kerahatHeader: 'Kerahat',
    step: 'Step',
    target: 'Goal',
    loadContent: 'Load',
    loadBtn: 'Load',
    readFirst10: 'Kahf (1-10)',
    readLast10: 'Kahf (Last 10)',
    read15Random: 'Read 1 Page',
    salavatAdam: 'Adam (as)',
    salavatIsa: 'Jesus (as)',
    salavatMuhammed: 'Salawat',
    salavatBedr: 'Badr & Kahf',
    tryAgain: 'Try Again',
    connectionError: 'Connection Error',
    offlineNoData: 'Offline content has not been downloaded yet.',
    pageInfo: 'Page',
    asrMethod: 'Asr Method',
    standard: 'Standard',
    hanafi: 'Hanafi',
    timeAdjustments: 'Time Adjustments (min)',
    save: 'Save',
    enableNotifications: 'Notifications',
    notificationGranted: 'Notifications Enabled',
    notificationsUnsupported: 'Notifications are not supported on this device.',
    notifications: 'Notifications',
    fontSize: 'Text Size',
    resetStep: 'Reset Counter',
    sound: 'Sound Effect',
    vibration: 'Vibration',
    wakeLock: 'Keep Screen On',
    autoZikr: 'Open Dhikr for the Time',
    autoZikrDesc: 'Opening Dhikr shows the list for the current time of day. If you pick another list, it stays until the next prayer time.',
    duha: 'Duha',
    remindersTitle: 'Prayer Reminders',
    reminderOff: 'Off',
    reminderAtTime: 'At prayer time',
    reminderBefore: '{n} min before',
    reminderSound: 'Sound',
    reminderVibrate: 'Vibration',
    reminderTest: 'Try it',
    reminderNoPermission: 'Notifications are off, so reminders cannot appear.',
    openSettings: 'Open settings',
    reminderHint: 'Works even when the app is closed. No sound if the phone is on silent.',
    soundNey: 'Ney flute',
    soundKanun: 'Qanun',
    soundWater: 'Water drops',
    soundChime: 'Soft chime',
    soundSystem: 'Phone notification sound',
    soundNone: 'Silent',
    iosVibrationWarning: 'Vibration may not work on iPhones due to iOS security restrictions.',
    timeTarget: 'Time',
    unlimited: 'Unlimited',
    minTarget: 'Min',
    ekHeader: 'Daily Tasks',
    addZikr: 'Add Dhikr',
    title: 'Title',
    type: 'Type',
    fixedCount: 'Fixed Count',
    timeBased: 'Timed',
    timeMin: 'Time + Min Count',
    minutes: 'Minutes',
    delete: 'Delete',
    back: 'Back',
    emptyPersonal: 'No personal dhikrs yet.',
    notifTimeLeftTemplate: '30 min left to {prayer}.',
    notifUnfinished: 'Dhikr not finished.',
    zikrCompletedTemplate: '{mode} dhikr completed.',
    downloading: 'Downloading...',
    downloadComplete: 'Download Complete',
    offlineReady: 'Offline Ready',
    offlineMode: 'OFFLINE',
    help: 'Help & About',
    aboutTitle: 'About & Usage',
    downloadFull: 'Download Full Quran (Offline)',
    downloadStepArabic: 'Downloading Arabic...',
    downloadStepTranslation: 'Downloading translation...',
    downloadStepTranslit: 'Downloading transliteration...',
    downloadStepSaving: 'Saving...',
    resetAllData: 'Reset (All Data)',
    reload: 'Reload',
    updateAvailable: 'Update available',
    updateNow: 'Update',
    dismiss: 'Close',
    prevPage: 'Previous page',
    nextPage: 'Next page',
    randomPage: 'Another page from the Quran',
    themeToggle: 'Toggle theme',
    minRemainingHint: 'Completes when timer ends and minimum count is reached',
    androidNativeFeatures: 'Android Native Features',
    volumeButtonZikr: 'Volume Keys to Count (+1)',
    floatingActive: 'Floating Active',
    floatingOpen: 'Floating Icon',
    floatingPermissionHint:
      'Enable "Display over other apps" on the next screen, then return and toggle again.',
    androidAppTitle: 'Android App',
    androidAppDesc: 'Install the app for volume-key counting & floating dhikr widget.',
    androidAppInstallHint:
      'Downloads the official Android installer directly. On first install, simply confirm "Download anyway" and "Allow from this source".',
    latestApkVersion: 'Latest version: {version}',
    downloadApk: 'Download App',
    downloadApkShort: 'Get App',
    themeTitle: 'Theme',
    themeLight: 'Light',
    themeDark: 'Dark',
    themeAuto: 'Auto',
    themeAutoDesc: 'Light from Sunrise ({sunrise}) to Sunset ({maghrib}), OLED dark at night.',
    lockscreenZikr: 'Lock Screen',
    lockscreenZikrActive: 'Lock Screen On',
    lockscreenVolumeKeys: 'Pocket / Screen-Off Volume Counter',
    lockscreenVolumeKeysHint: 'While Lock Screen dhikr is active, volume keys still count +1.',
    lockscreenPermissionHint: 'Notification permission is required for Lock Screen dhikr.',
    openAppSettings: 'Unlock Restricted Settings (App Info)',
    floatingRestrictedHelp:
      'If the overlay toggle is greyed out on Pixel / Android 13+, tap above → top-right ⋮ menu → "Allow restricted settings".',
    appUpdateTitle: 'App Update',
    checkForUpdate: 'Check',
    checkingUpdate: 'Checking...',
    appUpToDate: 'Your app is up to date',
    newVersionAvailable: 'New version v{version} available',
    downloadingUpdate: 'Downloading... {pct}%',
    installPermissionNeeded: 'Enable "Allow from this source" to install the update, then return and tap Update.',
    openInstallPermission: 'Allow Install',
    updateCheckFailed: 'Could not check for updates',
    updateInstallFailed: 'Download failed, please try again',
    pullToRefresh: 'Pull to refresh',
    releaseToRefresh: 'Release to refresh',
    refreshing: 'Refreshing...',
    refreshed: 'Up to date',
    freeCounter: 'Free counter',
    screenOffTitle: 'When the screen is off',
    screenAod: 'Always-on display',
    screenAodDesc: 'The dhikr shows as a live notification on the always-on display and the lock screen.',
    screenAodOld: 'This phone runs Android {v}. Live notifications need Android 16, so for now it shows on the lock screen only.',
    screenBlack: 'Black screen',
    screenBlackDesc: 'When the screen turns off, a black screen with large numbers opens. It follows your phone\'s brightness: dimmer in the dark, brighter in daylight. Uses more battery.',
    screenLock: 'Lock screen only',
    screenLockDesc: 'Nothing shows while the screen is off. Wake the phone to see the notification.',
    tryIt: 'Try it',
    tryNeedsSession: 'First tap "Lock Screen" or "Floating Icon" on the Dhikr tab.',
    blackNeedsOverlay: 'To open by itself it needs the "Display over other apps" permission.',
    giveAccess: 'Allow',
    liveNotAllowed: 'The phone has turned off live notifications for this app.',
    floatingTitle: 'Floating counter',
    floatingShape: 'Shape',
    shapeRing: 'Ring',
    shapePill: 'Pill',
    shapePlain: 'Plain',
    floatingBg: 'Background',
    floatingNumber: 'Number and text',
    opacity: 'Opacity',
    floatingVolumeKeys: 'Count with volume keys while floating',
    widgetsTitle: 'Home screen widgets',
    widgetsDesc: 'Choose colours, font, text size and opacity, then add it to the home screen. Long-press it there to resize; the text adapts.',
    widgetPrayer: 'Prayer Times',
    widgetNext: 'Current and Next Prayer',
    widgetAyah: 'A Verse from the Quran',
    widgetTasks: 'Daily Tasks',
    widgetDesign: 'Design and add',
    widgetsPlaced: 'On your home screen',
    widgetEdit: 'Edit',
    deviceTitle: 'Phone status',
    deviceModel: 'Phone',
    deviceLive: 'Live notification',
    devicePromoted: 'Promoted right now',
    deviceVolume: 'Volume key (screen on / off)',
    deviceOverlay: 'Display over apps',
    deviceNotif: 'Notification permission',
    deviceExact: 'On-time refresh',
    yes: 'Yes',
    no: 'No',
    liveUnsupported: 'Needs Android 16'
  },
  de: {
    appName: 'Gebet & Dhikr',
    location: 'Ort',
    detectLocation: 'Finden',
    searchCity: 'Stadt...',
    prayerTimes: 'Zeiten',
    tasbeeh: 'Dhikr',
    quran: 'Koran',
    settings: 'Optionen',
    times: 'Zeiten',
    calcMethod: 'Berechnungsmethode',
    language: 'Sprache',
    fajr: 'Fadschr',
    sunrise: 'Sonnenaufgang',
    dhuhr: 'Dhuhur',
    asr: 'Assr',
    maghrib: 'Maghrib',
    isha: 'Ischa',
    midnight: 'Mitternacht',
    teheccud: 'Zeit der Erhörung',
    kerahatMorning: 'Ischraq',
    kerahatNoon: 'Istiwa',
    kerahatEvening: 'Isfirar',
    remaining: 'Rest',
    loading: 'Laden...',
    error: 'Fehler',
    morningZikr: 'Morgen',
    ikindiZikr: 'Assr',
    nightZikr: 'Nacht',
    ekZikr: 'Täglich',
    personalZikr: 'Persönlich',
    tapToCount: 'Tippen',
    completed: 'Fertig',
    next: 'Weiter',
    nextZikr: 'Weiter',
    nextAyah: 'Weiter',
    reset: 'Reset',
    resetTime: 'Neu starten',
    areYouSure: 'Bist du sicher?',
    manualLocation: 'Ort',
    search: 'Suche',
    randomAyahs: 'Eine Seite aus dem Koran',
    turkishTrans: 'Aussprache',
    turkishMean: 'Bedeutung',
    amenarresulu: 'Amenarrasul',
    nextPrayer: 'Nächstes Gebet',
    now: 'Jetzt',
    bestTimeTeheccud: 'Nachtgebet',
    kerahatHeader: 'Kerahat',
    step: 'Schritt',
    target: 'Ziel',
    loadContent: 'Laden',
    loadBtn: 'Laden',
    readFirst10: 'Kahf (1-10)',
    readLast10: 'Kahf (Letzte 10)',
    read15Random: '1 Seite Lesen',
    salavatAdam: 'Adam (as)',
    salavatIsa: 'Jesus (as)',
    salavatMuhammed: 'Salavat',
    salavatBedr: 'Badr & Kahf',
    tryAgain: 'Wiederholen',
    connectionError: 'Verbindungsfehler',
    offlineNoData: 'Offline-Inhalt wurde noch nicht heruntergeladen.',
    pageInfo: 'Seite',
    asrMethod: 'Assr Methode',
    standard: 'Standard',
    hanafi: 'Hanafi',
    timeAdjustments: 'Zeitanpassungen (Min)',
    save: 'Speichern',
    enableNotifications: 'Benachrichtigungen',
    notificationGranted: 'Benachrichtigungen aktiviert',
    notificationsUnsupported: 'Benachrichtigungen werden auf diesem Gerät nicht unterstützt.',
    notifications: 'Benachrichtigungen',
    fontSize: 'Textgröße',
    resetStep: 'Reset',
    sound: 'Soundeffekt',
    vibration: 'Vibration',
    wakeLock: 'Bildschirm anlassen',
    autoZikr: 'Dhikr zur Tageszeit öffnen',
    autoZikrDesc: 'Beim Öffnen von Dhikr erscheint die Liste zur aktuellen Tageszeit. Wählst du eine andere, bleibt sie bis zur nächsten Gebetszeit.',
    duha: 'Duha',
    remindersTitle: 'Gebetszeit-Erinnerung',
    reminderOff: 'Aus',
    reminderAtTime: 'Zur Gebetszeit',
    reminderBefore: '{n} Min. vorher',
    reminderSound: 'Ton',
    reminderVibrate: 'Vibration',
    reminderTest: 'Testen',
    reminderNoPermission: 'Benachrichtigungen sind aus, es kommt keine Erinnerung.',
    openSettings: 'Einstellungen',
    reminderHint: 'Funktioniert auch bei geschlossener App. Im Lautlos-Modus kein Ton.',
    soundNey: 'Ney-Flöte',
    soundKanun: 'Kanun',
    soundWater: 'Wassertropfen',
    soundChime: 'Sanfter Klang',
    soundSystem: 'Benachrichtigungston des Handys',
    soundNone: 'Lautlos',
    iosVibrationWarning:
      'Vibration funktioniert auf iPhones aufgrund von iOS-Sicherheitsbeschränkungen möglicherweise nicht.',
    timeTarget: 'Zeit',
    unlimited: 'Unbegrenzt',
    minTarget: 'Min',
    ekHeader: 'Tägliche Aufgaben',
    addZikr: 'Dhikr hinzufügen',
    title: 'Titel',
    type: 'Typ',
    fixedCount: 'Anzahl',
    timeBased: 'Zeit',
    timeMin: 'Zeit + Min',
    minutes: 'Minuten',
    delete: 'Löschen',
    back: 'Zurück',
    emptyPersonal: 'Noch keine persönlichen Dhikrs.',
    notifTimeLeftTemplate: '30 Min bis {prayer}.',
    notifUnfinished: 'Dhikr nicht beendet.',
    zikrCompletedTemplate: '{mode} Dhikr abgeschlossen.',
    downloading: 'Herunterladen...',
    downloadComplete: 'Download abgeschlossen',
    offlineReady: 'Offline Bereit',
    offlineMode: 'OFFLINE',
    help: 'Hilfe & Über',
    aboutTitle: 'Über & Nutzung',
    downloadFull: 'Ganzen Koran herunterladen (Offline)',
    downloadStepArabic: 'Arabisch wird geladen...',
    downloadStepTranslation: 'Übersetzung wird geladen...',
    downloadStepTranslit: 'Aussprache wird geladen...',
    downloadStepSaving: 'Wird gespeichert...',
    resetAllData: 'Zurücksetzen (Alle Daten)',
    reload: 'Neu laden',
    updateAvailable: 'Neues Update verfügbar',
    updateNow: 'Aktualisieren',
    dismiss: 'Schließen',
    prevPage: 'Vorherige Seite',
    nextPage: 'Nächste Seite',
    randomPage: 'Eine andere Seite aus dem Koran',
    themeToggle: 'Design wechseln',
    minRemainingHint: 'Wird abgeschlossen, wenn Zeit und Mindestanzahl erreicht sind',
    androidNativeFeatures: 'Android-Funktionen',
    volumeButtonZikr: 'Lautstärketasten als Zähler (+1)',
    floatingActive: 'Schwebend Aktiv',
    floatingOpen: 'Schwebend',
    floatingPermissionHint:
      'Bitte "Über anderen Apps einblenden" im nächsten Menü erlauben und zurückkehren.',
    androidAppTitle: 'Android-App',
    androidAppDesc: 'Für Lautstärketasten-Zähler & schwebendes Dhikr installieren.',
    androidAppInstallHint:
      'Lädt die Android-Installationsdatei direkt herunter. Bei der ersten Installation einfach „Trotzdem herunterladen“ und „Aus dieser Quelle zulassen“ bestätigen.',
    latestApkVersion: 'Neueste Version: {version}',
    downloadApk: 'App laden',
    downloadApkShort: 'Laden',
    themeTitle: 'Design',
    themeLight: 'Hell',
    themeDark: 'Dunkel',
    themeAuto: 'Auto',
    themeAutoDesc: 'Hell zwischen Sonnenaufgang ({sunrise}) und Sonnenuntergang ({maghrib}), nachts OLED-dunkel.',
    lockscreenZikr: 'Sperrbildschirm',
    lockscreenZikrActive: 'Sperrbildschirm An',
    lockscreenVolumeKeys: 'Taschenmodus (Lautstärketasten)',
    lockscreenVolumeKeysHint: 'Bei aktivem Sperrbildschirm-Dhikr zählen Lautstärketasten auch bei aus-geschaltetem Display +1.',
    lockscreenPermissionHint: 'Für Sperrbildschirm-Dhikr wird die Benachrichtigungsberechtigung benötigt.',
    openAppSettings: 'Eingeschränkte Einstellungen (App-Info)',
    floatingRestrictedHelp:
      'Falls der Schalter auf Pixel / Android 13+ gesperrt ist: oben tippen → Menü ⋮ oben rechts → "Eingeschränkte Einstellungen zulassen".',
    appUpdateTitle: 'App-Update',
    checkForUpdate: 'Prüfen',
    checkingUpdate: 'Prüfe...',
    appUpToDate: 'App ist aktuell',
    newVersionAvailable: 'Neue Version v{version} verfügbar',
    downloadingUpdate: 'Wird heruntergeladen... {pct}%',
    installPermissionNeeded: 'Bitte "Aus dieser Quelle zulassen" aktivieren, zurückkehren und erneut auf Aktualisieren tippen.',
    openInstallPermission: 'Installation erlauben',
    updateCheckFailed: 'Update-Prüfung fehlgeschlagen',
    updateInstallFailed: 'Download fehlgeschlagen, erneut versuchen',
    pullToRefresh: 'Zum Aktualisieren ziehen',
    releaseToRefresh: 'Zum Aktualisieren loslassen',
    refreshing: 'Wird aktualisiert...',
    refreshed: 'Aktuell',
    freeCounter: 'Freier Zähler',
    screenOffTitle: 'Bei ausgeschaltetem Display',
    screenAod: 'Always-on-Display',
    screenAodDesc: 'Der Dhikr erscheint als Live-Benachrichtigung auf dem Always-on-Display und dem Sperrbildschirm.',
    screenAodOld: 'Dieses Gerät hat Android {v}. Live-Benachrichtigungen gibt es ab Android 16; bis dahin nur auf dem Sperrbildschirm.',
    screenBlack: 'Schwarzer Bildschirm',
    screenBlackDesc: 'Beim Ausschalten öffnet sich ein schwarzer Bildschirm mit großen Zahlen. Er folgt der Helligkeit des Handys: im Dunkeln dunkler, bei Tageslicht heller. Braucht mehr Akku.',
    screenLock: 'Nur Sperrbildschirm',
    screenLockDesc: 'Bei ausgeschaltetem Display ist nichts zu sehen; nach dem Aufwecken steht die Benachrichtigung auf dem Sperrbildschirm.',
    tryIt: 'Testen',
    tryNeedsSession: 'Tippe zuerst im Tab Dhikr auf „Sperrbildschirm“ oder „Schwebend“.',
    blackNeedsOverlay: 'Zum automatischen Öffnen wird „Über anderen Apps einblenden“ benötigt.',
    giveAccess: 'Erlauben',
    liveNotAllowed: 'Live-Benachrichtigungen sind für diese App ausgeschaltet.',
    floatingTitle: 'Schwebender Zähler',
    floatingShape: 'Form',
    shapeRing: 'Ring',
    shapePill: 'Pille',
    shapePlain: 'Schlicht',
    floatingBg: 'Hintergrund',
    floatingNumber: 'Zahl und Text',
    opacity: 'Deckkraft',
    floatingVolumeKeys: 'Mit Lautstärketasten zählen, solange er schwebt',
    widgetsTitle: 'Startbildschirm-Widgets',
    widgetsDesc: 'Farben, Schriftart, Schriftgröße und Deckkraft wählen und zum Startbildschirm hinzufügen. Dort lange drücken, um die Größe zu ändern; die Schrift passt sich an.',
    widgetPrayer: 'Gebetszeiten',
    widgetNext: 'Aktuelles und nächstes Gebet',
    widgetAyah: 'Ein Vers aus dem Koran',
    widgetTasks: 'Tägliche Aufgaben',
    widgetDesign: 'Gestalten',
    widgetsPlaced: 'Auf deinem Startbildschirm',
    widgetEdit: 'Bearbeiten',
    deviceTitle: 'Gerätestatus',
    deviceModel: 'Gerät',
    deviceLive: 'Live-Benachrichtigung',
    devicePromoted: 'Gerade hervorgehoben',
    deviceVolume: 'Lautstärketaste (Display an / aus)',
    deviceOverlay: 'Über Apps einblenden',
    deviceNotif: 'Benachrichtigungen',
    deviceExact: 'Pünktliche Aktualisierung',
    yes: 'Ja',
    no: 'Nein',
    liveUnsupported: 'Ab Android 16'
  }
};

export interface ZikrTextEntry {
  t: string;
  m: string;
}

export const ZIKR_DB = {
  fatiha: {
    tr: { t: '', m: "Hamd, Alemlerin Rabbi, Rahman, Rahim, din gününün sahibi Allah'a mahsustur..." },
    en: { t: '', m: 'All praise is due to Allah, Lord of the worlds, The Entirely Merciful, The Especially Merciful...' },
    de: { t: '', m: 'Alles Lob gebührt Allah, dem Herrn der Welten, dem Allerbarmer, dem Barmherzigen...' }
  },
  estag: {
    tr: { t: 'Estağfirullah el azim ve etûbü ileyh', m: "Azim olan Allah'tan bağışlanma dilerim." },
    en: { t: 'Astaghfirullah al-azim wa atubu ilayh', m: 'I seek forgiveness from Allah, the Magnificent.' },
    de: { t: 'Astaghfirullah al-azim wa atubu ilayh', m: 'Ich bitte Allah, den Allmächtigen, um Vergebung.' }
  },
  salavatM: {
    tr: {
      t: 'Allahümme salli alâ seyyidinâ Muhammedin ve alâ âli seyyidinâ Muhammed',
      m: "Allah'ım! Efendimiz Muhammed'e ve Efendimiz Muhammed'in ailesine salat eyle."
    },
    en: {
      t: 'Allahumma salli ala sayyidina Muhammadin wa ala ali sayyidina Muhammad',
      m: 'O Allah, send prayers upon our Master Muhammad and upon the family of our Master Muhammad.'
    },
    de: {
      t: 'Allahumma salli ala sayyidina Muhammadin wa ala ali sayyidina Muhammad',
      m: 'O Allah, segne unseren Meister Muhammad und die Familie unseres Meisters Muhammad.'
    }
  },
  salavatA: {
    tr: { t: 'Allâhümme salli alâ seyyidinâ Âdem', m: "Allah'ım! Efendimiz Adem'e salat eyle." },
    en: { t: 'Allahumma salli ala sayyidina Adam', m: 'O Allah, send prayers upon our Master Adam.' },
    de: { t: 'Allahumma salli ala sayyidina Adam', m: 'O Allah, segne unseren Meister Adam.' }
  },
  salavatI: {
    tr: { t: 'Allâhümme salli alâ seyyidinâ İsâ', m: "Allah'ım! Efendimiz İsa'ya salat eyle." },
    en: { t: 'Allahumma salli ala sayyidina Isa', m: 'O Allah, send prayers upon our Master Jesus.' },
    de: { t: 'Allahumma salli ala sayyidina Isa', m: 'O Allah, segne unseren Meister Jesus.' }
  },
  salavatB: {
    tr: {
      t: 'Allâhumme salli alâ seyyidinâ Muhammedin ve alâ âli seyyidinâ Muhammed ve alâ ashâbi’l-Kehfi ve ashâbi’r-Rakîmi ve ashâbi Bedrin ve melaiketi Bedri, sallallâhu teâlâ aleyhi ve sellem.',
      m: "Allah'ım! Efendimiz Muhammed'e, ailesine, Ashab-ı Kehf'e, Rakim sahiplerine, Bedir ashabına ve Bedir meleklerine salat eyle."
    },
    en: {
      t: 'Allahumma salli ala sayyidina Muhammadin wa ala ali sayyidina Muhammad wa ala ashab il-kahfi wa ashab ir-raqimi wa ashab i-badrin wa malaikati badrin, sallallahu teala aleyhi ve sellem.',
      m: 'O Allah, send prayers upon our Master Muhammad, his family, the Companions of the Cave, the Companions of the Inscription, the Companions of Badr and the Angels of Badr.'
    },
    de: {
      t: 'Allahumma salli ala sayyidina Muhammadin wa ala ali sayyidina Muhammad wa ala ashab il-kahfi wa ashab ir-raqimi wa ashab i-badrin wa malaikati badrin, sallallahu teala aleyhi ve sellem.',
      m: 'O Allah, segne unseren Meister Muhammad, seine Familie, die Gefährten der Höhle, die Leute der Inschrift, die Gefährten von Badr und die Engel von Badr.'
    }
  },
  kuddus: {
    tr: { t: 'El-Kuddüs, El-Kuddüs', m: 'Ey her türlü eksiklikten münezzeh olan.' },
    en: { t: 'Al-Quddus, Al-Quddus', m: 'O The Holy, O The Pure One.' },
    de: { t: 'Al-Quddus, Al-Quddus', m: 'O der Heilige, O der Reine.' }
  },
  ek_list: {
    tr: [
      { id: 'kafnun', text: '33 defa "Kaf" "Nun" "Mim" yaz', sub: '', arabic: 'ق ن م' },
      {
        id: 'besmele_full',
        text: 'Besmele zikri (10 dakika)',
        sub: 'Bismillah - Bismirrahman - Bismirrahim - Bismillahirrahman - Bismillahirrahim - Bismirrahmanirrahim - Bismillahirrahmanirrahim'
      }
    ] as ChecklistItem[],
    en: [
      { id: 'kafnun', text: 'Write "Kaf" "Nun" "Mim" 33 times', sub: '', arabic: 'ق ن م' },
      {
        id: 'besmele_full',
        text: 'Basmala Dhikr (10 minutes)',
        sub: 'Bismillah - Bismirrahman - Bismirrahim - Bismillahirrahman - Bismillahirrahim - Bismirrahmanirrahim - Bismillahirrahmanirrahim'
      }
    ] as ChecklistItem[],
    de: [
      { id: 'kafnun', text: 'Schreibe "Kaf" "Nun" "Mim" 33 mal', sub: '', arabic: 'ق ن م' },
      {
        id: 'besmele_full',
        text: 'Basmala Dhikr (10 Minuten)',
        sub: 'Bismillah - Bismirrahman - Bismirrahim - Bismillahirrahman - Bismillahirrahim - Bismirrahmanirrahim - Bismillahirrahmanirrahim'
      }
    ] as ChecklistItem[]
  }
} as const;

export const HELP_CONTENT: Record<Lang, HelpSection[]> = {
  tr: [
    {
      title: '1. Ana Ekran: Vakitler',
      items: [
        { text: 'Uygulamayı ilk açtığınızda bizi karşılayan ekran burasıdır.' },
        {
          label: 'Vakit Sayacı',
          text: 'En üstteki yeşil alanda bir sonraki namaz vaktine kalan süreyi ve seçili konumu görebilirsiniz.'
        },
        {
          label: 'Çevrimdışı Hesaplama',
          text: 'Tüm namaz vakitleri cihazınızda internetsiz olarak astronomik yöntemle hesaplanır. Hanefi veya Standart seçimi sadece İkindi vaktini etkiler.'
        },
        {
          label: 'Özel Vakitler',
          text: 'Teheccüd (Vakt-i İcabet) ve Kerahat vakitleri konuma ve güne göre otomatik hesaplanır.'
        }
      ]
    },
    {
      title: '2. Tesbihat ve Zikirler',
      items: [
        {
          label: 'Mod Seçimi',
          text: 'Üstteki sekmelerden Sabah, İkindi, Yatsı, Günlük veya Kişisel modlarından birini seçebilirsiniz.'
        },
        {
          label: 'Zikir Çekme',
          text: 'Büyük daireye dokunarak sayacı ilerletin. Sayılı zikirler tamamlandığında otomatik olarak ilerler; okuma ve süreli adımlarda alttaki veya sağ alttaki butonlarla geçiş yapılır.'
        },
        {
          label: 'Kişisel Zikir',
          text: '"Kişisel" sekmesinden "Zikir Ekle" ile sayılı, limitsiz, süreli veya "Süre + Min Sayı" türünde kendi zikirlerinizi ekleyebilirsiniz.'
        },
        {
          label: 'Sıfırlama',
          text: 'Sağ üstteki "Sıfırla" yalnızca aktif adımı başa alır; "Başa Dön" ise onay sonrası o vaktin tüm tesbihatını sıfırlar.'
        }
      ]
    },
    {
      title: "3. Kur'an Okuma",
      items: [
        {
          label: 'Sayfa Okuma',
          text: 'Her açılışta Kur’an’dan bir sayfa (Arapça, Okunuş ve Meal) getirir; önceki/sonraki ve yenile butonlarıyla başka sayfalara geçebilirsiniz.'
        }
      ]
    },
    {
      title: '4. Ayarlar ve Çevrimdışı Kullanım',
      items: [
        {
          label: 'Konum',
          text: 'Şehir adını elle arayıp seçebilir veya GPS ikonuyla otomatik bulabilirsiniz.'
        },
        {
          label: "Tüm Kur'an'ı İndir",
          text: 'Tek dokunuşla 604 sayfanın tamamını (Arapça, Meal ve Okunuş) cihazınızın yerel veritabanına indirir. Böylece internetsizken de tüm sayfalar ve tesbihat okumaları anında açılır.'
        },
        {
          label: 'Dil, Tema ve Yazı Boyutu',
          text: 'TR / EN / DE dillerini, Aydınlık / OLED Karanlık / Otomatik tema modunu ve yazı boyutunu ayarlayabilirsiniz.'
        }
      ]
    },
    {
      title: 'İpuçları',
      items: [
        {
          label: 'Bildirimler',
          text: 'Uygulama açıkken vakit girmeden 30 dakika önce ve bitmemiş tesbihatlar için hatırlatma gönderir.'
        },
        {
          label: 'Uygulama Olarak Yükleme',
          text: 'Tarayıcı menüsünden "Ana Ekrana Ekle" veya "Yükle" seçeneği ile telefonunuza uygulama olarak kurabilirsiniz.'
        }
      ]
    }
  ],
  en: [
    {
      title: '1. Main Screen: Prayer Times',
      items: [
        {
          label: 'Time Counter',
          text: 'The top card shows the countdown to the next prayer and your current location.'
        },
        {
          label: 'Offline Calculation',
          text: 'All prayer times are computed offline on your device. Switching between Standard and Hanafi affects only Asr.'
        },
        {
          label: 'Special Times',
          text: 'Tahajjud (Time of Acceptance) and Karaha times are calculated automatically for each day.'
        }
      ]
    },
    {
      title: '2. Dhikr & Tasbeeh',
      items: [
        {
          label: 'Modes',
          text: 'Choose Morning, Asr, Night, Daily, or Personal at the top.'
        },
        {
          label: 'Counting',
          text: 'Tap the circle to count. Fixed-count steps advance automatically when finished; timed and reading steps use the completion/next buttons.'
        },
        {
          label: 'Personal Dhikr',
          text: 'Add your own fixed, unlimited, timed, or timed + minimum count dhikrs in the Personal tab.'
        }
      ]
    },
    {
      title: '3. Quran Reading',
      items: [
        {
          label: 'Page Reader',
          text: 'Displays Arabic text, transliteration, and translation of a page from the Quran. Move with the previous and next buttons, or refresh for another page.'
        }
      ]
    },
    {
      title: '4. Settings & Offline Mode',
      items: [
        {
          label: 'Download Full Quran',
          text: 'Downloads all 604 pages into local storage (IndexedDB) so Quran reading and dhikr readings work completely offline.'
        },
        {
          label: 'Language, Theme & Font',
          text: 'Switch between TR / EN / DE, Light / OLED Dark / Auto themes, and adjust text scale.'
        }
      ]
    }
  ],
  de: [
    {
      title: '1. Hauptbildschirm: Gebetszeiten',
      items: [
        {
          label: 'Countdown',
          text: 'Oben sehen Sie die verbleibende Zeit bis zum nächsten Gebet und Ihren Standort.'
        },
        {
          label: 'Offline-Berechnung',
          text: 'Alle Gebetszeiten werden offline auf Ihrem Gerät berechnet. Die Auswahl Standard/Hanafi ändert nur Assr.'
        },
        {
          label: 'Spezielle Zeiten',
          text: 'Tahajjud und Kerahat-Zeiten werden täglich automatisch berechnet.'
        }
      ]
    },
    {
      title: '2. Dhikr & Tasbih',
      items: [
        {
          label: 'Modi',
          text: 'Wählen Sie oben Morgen, Assr, Nacht, Täglich oder Persönlich.'
        },
        {
          label: 'Persönliches Dhikr',
          text: 'Erstellen Sie eigene gezählte, unbegrenzte, zeitgesteuerte oder kombinierte (Zeit + Mindestanzahl) Dhikrs.'
        }
      ]
    },
    {
      title: '3. Koran Lesen',
      items: [
        {
          label: 'Seitenleser',
          text: 'Zeigt Arabisch, Aussprache und Bedeutung einer Seite aus dem Koran. Mit Vor, Zurück oder Aktualisieren zu anderen Seiten wechseln.'
        }
      ]
    },
    {
      title: '4. Einstellungen & Offline',
      items: [
        {
          label: 'Ganzen Koran herunterladen',
          text: 'Speichert alle 604 Seiten lokal in IndexedDB, sodass alles auch ohne Internet funktioniert.'
        }
      ]
    }
  ]
};
