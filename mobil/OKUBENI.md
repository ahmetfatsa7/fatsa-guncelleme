# Fatsa İnşaat mobil uygulaması (iPhone + Android)

Uygulama, Claude'daki Fatsa İnşaat uygulamasını telefonda kendi penceresinde açar
(masaüstü uygulamasıyla aynı mantık). Fatsa'da yapılan her güncelleme telefonda da
kendiliğinden görünür; uygulamayı yeniden kurmanız gerekmez. Veriler Claude'dadır,
telefonda ayrı bir kopya tutulmaz. İnternet gerekir.

- Claude'un başlığı ve düğmeleri gizlidir; ekranda yalnız Fatsa görünür.
- Claude'un başka sayfalarına (sohbet, ayarlar…) geçilmez; gidilirse Fatsa'ya geri döner.
- Yedek, PDF, Excel gibi indirmelerde telefonun **paylaş** penceresi açılır:
  "Dosyalara Kaydet", WhatsApp, Mail vb. seçilir.
- WhatsApp ve dış bağlantılar telefonun kendi uygulamasında açılır.
- Fiş fotoğrafı için kamera / fotoğraflar izni istenir.

## Android

1. Telefonda şu adresi açın:
   https://github.com/ahmetfatsa7/fatsa-guncelleme/releases/latest/download/FatsaInsaat.apk
2. İnen **FatsaInsaat.apk** dosyasına dokunun. "Bilinmeyen uygulamalar" uyarısı çıkarsa
   **Ayarlar** › bu kaynağa **izin ver**, geri dönüp **Yükle**.
3. Uygulamayı açın, Claude hesabınıza **e-posta ile** girin (Google ile giriş uygulama
   içinde çalışmayabilir). Bir kez yeterli.

Kabukta (bu klasörde) bir değişiklik olursa aynı adresten yeni APK'yı indirip kurmanız
yeterli; eskisinin üzerine kurulur, oturum kalır.

## iPhone (Mac'te Xcode ile)

Apple, mağaza dışı uygulamaları yalnız Xcode ile kurdurur.

Bir kez:
1. Mac'e App Store'dan **Xcode**'u kurun (büyük indirme, bir kez açıp ek bileşenleri kurmasına izin verin).
2. Xcode › Settings › Accounts › **+** › Apple ID ile giriş yapın.
3. iPhone'u kabloyla Mac'e bağlayın; iPhone'da **Ayarlar › Gizlilik ve Güvenlik › Geliştirici Modu**'nu açın (yeniden başlatır).

Kurulum (Terminal):
```
cd ~/Desktop && git clone https://github.com/ahmetfatsa7/fatsa-guncelleme.git
cd fatsa-guncelleme/mobil && npm install && npx cap sync ios && npx cap open ios
```
Xcode açılınca:
1. Soldan **App** › **Signing & Capabilities** › **Team**: kendi adınızı seçin.
   "Bundle Identifier" hata verirse sonuna bir şey ekleyin (ör. `com.fatsainsaat.mobil.ahmet`).
2. Üstteki cihaz listesinden **iPhone'unuzu** seçip ▶ (Run) düğmesine basın.
3. iPhone'da ilk açılışta "Güvenilmeyen geliştirici" çıkarsa:
   **Ayarlar › Genel › VPN ve Cihaz Yönetimi** › Apple ID'niz › **Güven**.

Ücretsiz Apple hesabında uygulama **7 gün** çalışır; sonra iPhone'u bağlayıp Xcode'da
tekrar ▶ demek yeterli (veriler Claude'da olduğu için bir şey kaybolmaz).
Yıllık 99 $ Apple Developer hesabıyla süre 1 yıla çıkar ve TestFlight ile kablosuz kurulabilir.

## Teknik

- Capacitor 9 (`capacitor.config.json`): `server.url` = canlı Fatsa adresi.
- `www/fatsa-kabuk.js`: Claude sayfasına eklenen betik (gezinme kilidi, görünüm kilidi,
  indirmeleri paylaş penceresine yönlendirme). iPhone'da `ios/App/App/CapacitorView.swift`
  (WKUserScript), Android'de `MainActivity.java` (addDocumentStartJavaScript) ekler.
- Android'de Fatsa çerçevesi için üçüncü taraf çerezleri açıktır.
- `.github/workflows/mobil.yml`: `mobil/` değişince APK derlenir ve Sürümler sayfasına konur;
  iPhone projesi imzasız derlenip denetlenir.
- APK imza anahtarı depoda tutulmaz; GitHub gizli değerlerinden gelir (`FATSA_IMZA_P12`: PKCS12
  dosyasının base64 hali, `FATSA_IMZA_SIFRE`). Değerler yoksa derleme durur. Aralık 2026'da anahtar
  yenilendi: 1.0.8 ve öncesi kurulu telefonda eski uygulama silinip yenisi bir kez kurulur.
- Test: `npm test` (Playwright ile sahte Claude sayfasında 13 kontrol).
- Sınır: gerçek, oturum açık Claude sayfasında henüz denenmedi; Claude sayfa yapısını
  değiştirirse görünüm kilidi güncellenmesi gerekebilir.
