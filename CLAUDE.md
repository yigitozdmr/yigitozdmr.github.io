# Portfolyo sitesi: çalışma notları

Yiğit Özdemir'in kişisel sitesi. Okuru herkes: öğrenciler, geliştiriciler, ekip arkadaşları ve işverenler. Site kendini
"görüşelim" diye satmaz; Yiğit'i ve yaptıklarını gezdirerek, oynatarak anlatır. Yiğit ile Türkçe konuş.

Ana fikir: ziyaretçiyi Yiğit'in denetim robotu gezdirir. Sayfa kaydıkça robot 3B gece dünyasında yol alır, lidarıyla
çevresini tarar ve her bölüm kendi sahnesinde durur. İsteyen robotu kendisi de sürebilir.

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm run dev` | Yerel sunucu, http://localhost:4321 |
| `npm run check` | Tip kontrolü, testler, build ve `scripts/verify-dist.mjs`. CI da bunu çalıştırır |
| `npm test` | Yalnızca `tests/`: harita, lidar, yol, tesisin geçilebilirliği |
| `npm run scenes` | Paylaşım görsellerinin sahnelerini `src/assets/og` altına yeniden çizer. `npm run dev` açıkken, Playwright kurulu bir ortamda çalıştır |

Her değişiklikten sonra: `npm run check`, ardından sayfayı 390 px ve 1440 px genişlikte, açık ve koyu temada ekran
görüntüsüyle kontrol et. Sonra PR aç, CI geçince merge et. `main`'e giren her commit `.github/workflows/site.yml` ile yayınlanır.
Başsız Chromium'da 3B için `--use-angle=swiftshader --enable-webgl --ignore-gpu-blocklist --enable-unsafe-swiftshader` gerekir;
yazılımla çizdiği için yavaştır, sahnenin oturmasını birkaç saniye bekle.

## İçerik

- `src/content/projects/*.yaml`: proje başına tek dosya. Yeni proje eklemek için yeni dosya yeterli.
  - `scene`: 3B dünyadaki durağı. Özel sahnesi olmayan proje için yazma, varsayılan `road` her projeye uyar.
  - `demo`: ana sayfada projeyle gösterilen küçük etkileşim (`shap`, `wifi`, `token`). `sceneNote`: sahnenin neyi gösterdiği.
  - `caseStudy` varsa iki dilde detay sayfası ve paylaşım görseli kendiliğinden oluşur. Yoksa proje yalnızca ana sayfada görünür.
  - `flow` adımlarında `mine: true`, o parçayı Yiğit'in geliştirdiği anlamına gelir ve turuncu çizilir. Doğrulanmadan işaretleme.
- `src/content/experience/*.yaml`: iş başına tek dosya.
- `src/content/profile.yaml`: kimlik, karşılama, öne çıkanlar, yetkinlikler, eğitim, iletişim. Her yetkinlik grubu gökyüzünde bir takımyıldız olur.
- `src/i18n/index.ts`: arayüz metinleri ve adres kuralları.
- `tr` ve `en` alanlarının ikisi de zorunlu. Eksik çeviri build'i durdurur (`src/content.config.ts`).

## 3B dünya (`src/world`)

- `boot.ts` sayfa yüklendikten sonra `scene.ts`'i getirir. Metin 3B'yi beklemez; WebGL yoksa site onsuz da eksiksiz çalışır.
- Bir bölüm sahnesini `data-scene` ile seçer. Durakların yeri, kamera açısı ve yol `route.ts` içinde. `narrow`, dar ekranda
  kameranın önüne bir şey giriyorsa kullanılır.
- Dünyanın çoğu nokta bulutudur (`cloud.ts`). Noktalar, `grid.ts`'teki haritada robotun lidarı o hücreyi görünce parlar.
- `landmarks.ts` sahnelerdeki yapılar, `robot.ts` robot, `letters.ts` ilk ekrandaki isim, `drive.ts` sürüş.
- Demolar `state.ts` üzerinden dünyayla konuşur: değeri yaz, `touch()` çağır.
- **Sürüş hiçbir yerde baştan başlamaz.** Robot nerede bırakıldıysa oradan devam eder. `DriveHud.astro` sürüş ekranı ve
  okuma panelidir: bir yere yaklaşınca bölümün kendi `.copy` öğesi panele taşınır (demo çalışmaya devam eder), altına
  `CaseStudy.astro` eklenir; kapanınca metin yerine döner. "Siteye dön", sayfayı robotun vardığı bölümde açar.
- `trip.ts` sürüşü sekme boyunca saklar (`sessionStorage`): konum, bulunan sızıntılar, harita. Proje sayfalarındaki
  "Sürmeye devam et" (`DriveLink.astro`) ve tarayıcının geri düğmesi bununla kaldığı yerden sürdürür.
- `grid.ts` ve `route.ts` tarayıcı ve three.js olmadan çalışır; testler bunları doğrudan içe aktarır. Böyle kalsınlar.
- Yavaş cihazda önce çözünürlük, sonra nokta sayısı kendiliğinden düşer (`watch`).
- **three.js sürümü sabit** (`0.187.0`): yükseltince bütün sahneleri yeniden gözden geçir.

## Kararlar

- **Astro, statik çıktı.** İçerik HTML'de; JavaScript yalnızca 3B dünya, demolar, tema ve hareket seçimi için.
- **Gece varsayılan temadır**, gündüz açık temadır. Seçim tarayıcıda saklanır.
- **Hareket durdurulabilir.** Üstteki düğme veya sistemin "hareketi azalt" ayarı animasyonları kapatır; o zaman her sahne tek kare çizilir.
- **Turuncu (`--amber`) bir anlam taşır:** Yiğit'in kendi işi, robotu ve ana eylem. Süs olarak kullanma.
- **Sahnelerdeki sayılar gerçektir:** kuledeki 170 ışıklı pencere Etiqa'daki commit sayısı, tesisin duvarları ekibin robotunun
  simülasyonda çıkardığı SLAM haritasıdır (`facility.png`, iki kapısı robot geçsin diye açıldı). Temsilî olan her şey
  (SHAP demosunun modeli, örnek ağlar) sayfada öyle olduğunu söyler; bu notları kaldırma.
- **Demo kuralları projelerin kendi kodundandır:** WiFi puanları WiFi Security Lab'den, yanıt kodları secure-flask-api'den.
- **CV indirme yok.** Yiğit kaldırılmasını istedi.
- **Adresler:** Türkçe `/`, `/projeler/<slug>/`. İngilizce `/en/`, `/en/projects/<slug>/`.
- **Yazı tipi:** Archivo değişken yazı tipi (`wght`, `wdth`), Latin ve Türkçe karakterlere indirgenip `src/assets/fonts`
  altına kondu. `og-*.ttf` dosyaları yalnızca build sırasında paylaşım görselleri için kullanılır, çünkü satori woff2 okuyamıyor.
  Yeni bir karakter gerekiyorsa alt küme yeniden üretilmeli.
- **Pages kaynağı "GitHub Actions" olmalı:** Settings → Pages → Build and deployment → Source.

## Doğruluk ve gizlilik

- Deneyim, rakam, ödül veya bağlantı uydurma. Kaynak Yiğit'in CV'si; çelişki varsa Yiğit'e sor.
- Repo herkese açık. Telefon, adres, anahtar, Etiqa'ya ait kod, ekran görüntüsü veya müşteri adı koyma.
- CV'yi repoya ekleme. İçinde telefon ve referansların iletişim bilgileri var.
- Ekip arkadaşlarının adlarını ve özel repolardaki kodu yayınlama.
