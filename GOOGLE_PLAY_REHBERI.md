# FLIP GRID — Google Play Yayınlama Rehberi

Bu proje artık **PWABuilder** ve **Google Play Console** için %100 hazırdır! Aşağıdaki tüm zorunlu dosyalar klasöre eklendi:

* `manifest.json` — Android tam ekran uygulama kimliği
* `sw.js` — Çevrimdışı (internetsiz) çalışma desteği
* `icons/icon-192.png`, `icons/icon-512.png`, `icons/icon-maskable-512.png` — Google Play ve Android adaptif uygulama ikonları
* `store/feature-graphic-1024x500.png` — Google Play mağaza kapak görseli (1024×500)
* `privacy.html` — Google Play'in zorunlu istediği Gizlilik Politikası sayfası

---

## 5 Dakikada `.aab` Paketi Alma (PWABuilder Yöntemi)

1. **Oyunu HTTPS ile Canlıya Al:**
   * https://app.netlify.com/drop adresine git ve bu klasörü (`yapay zeka oyun tasarımı`) sürükle-bırak yap (örnek link: `https://flip-grid.netlify.app`).
2. **PWABuilder ile Android Paketi Üret:**
   * https://www.pwabuilder.com adresine gir → canlı linkini yapıştır → **Start** de.
   * **Package for Stores → Android (Google Play)** butonuna tıkla.
   * Paket adını yaz (ör. `com.seninadin.flipgrid`), **Generate Package** diyerek `.zip` paketini indir.
   * İndirilen paketin içinde Google Play'e yüklenecek **`.aab`** dosyan, imza anahtarın (`.keystore` — mutlaka sakla!) ve `assetlinks.json` bulunur.
3. **Adres Çubuğunu Gizlemek İçin (TWA Doğrulama):**
   * PWABuilder'ın verdiği `assetlinks.json` dosyasını proje klasöründe `.well-known/assetlinks.json` olarak koyup Netlify'ı güncelle → Android uygulamasında tarayıcı çubuğu tamamen gizlenir, %100 tam ekran oyun olarak açılır!

---

## Google Play Console Yükleme Kontrol Listesi

1. **Hesap:** https://play.google.com/console (tek seferlik \$25 geliştirici kaydı).
2. **Uygulama İkonu (512×512):** `icons/icon-512.png` dosyasını yükle.
3. **Özellik Grafiği (1024×500):** `store/feature-graphic-1024x500.png` dosyasını yükle.
4. **Gizlilik Politikası Linki:** `https://SENIN-LINKIN.netlify.app/privacy.html` adresini yapıştır.
5. **Paket Yükleme:** PWABuilder'dan aldığın `.aab` dosyasını **Kapalı Test (Closed Testing)** sürümüne yükle.
6. **Test Süreci:** Yeni bireysel hesaplarda en az 12 test kullanıcısını 14 gün boyunca kapalı testte ekle, ardından **Üretim (Production)** onayıyla Google Play'de yayınla!
