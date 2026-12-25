# Portfolyo sitesi: çalışma notları

Yiğit Özdemir'in portfolyosu. Hedef okur: junior yazılım pozisyonu için bakan işe alımcı veya teknik yönetici.
İlk 30 saniyede "görüşelim" dedirtmeli. Yiğit ile Türkçe konuş.

## Komutlar

| Komut | Ne yapar |
| --- | --- |
| `npm run dev` | Yerel sunucu, http://localhost:4321 |
| `npm run check` | Tip kontrolü, build ve `scripts/verify-dist.mjs`. CI da bunu çalıştırır |
| `python scripts/web-cv.py <orijinal.pdf>` | CV'nin web sürümünü üretir (telefon ve referanslar çıkarılır). Türkçe ve İngilizce CV için ayrı ayrı çalıştır |

Her değişiklikten sonra: `npm run check`, ardından sayfayı 390 px ve 1440 px genişlikte, açık ve koyu temada ekran
görüntüsüyle kontrol et. Sonra PR aç, CI geçince merge et. `main`'e giren her commit `.github/workflows/site.yml` ile yayınlanır.

## İçerik

- `src/content/projects/*.yaml`: proje başına tek dosya. Yeni proje eklemek için yeni dosya yeterli.
  - `size`: `lead` (en üstteki büyük panel, tek proje), `feature` (metin ve şema), `row` (alttaki liste).
  - `caseStudy` varsa iki dilde detay sayfası ve paylaşım görseli kendiliğinden oluşur. Yoksa proje yalnızca ana sayfada görünür.
  - `flow` adımlarında `mine: true`, o parçayı Yiğit'in geliştirdiği anlamına gelir ve turuncu çizilir. Doğrulanmadan işaretleme.
- `src/content/experience/*.yaml`: iş başına tek dosya.
- `src/content/profile.yaml`: kimlik, ilk ekrandaki kanıtlar, yetkinlikler, eğitim, iletişim.
- `src/i18n/index.ts`: arayüz metinleri ve adres kuralları.
- `tr` ve `en` alanlarının ikisi de zorunlu. Eksik çeviri build'i durdurur (`src/content.config.ts`).

## Kararlar

- **Astro, statik çıktı.** İçerik sitesi için sayfada framework JavaScript'i gerekmiyor. Tek script tema seçimi.
- **İlk ekran SHAP waterfall grafiği biçiminde.** Bitirme projesinin konusu açıklanabilir karar destek; site de kararı
  kanıtlarla açıklıyor. Adım uzunlukları temsilî, bunu söyleyen not kaldırılmamalı.
- **Turuncu (`--amber`) bir anlam taşır:** Yiğit'in kendi işi veya kanıtı. Süs olarak kullanma.
- **Adresler:** Türkçe `/`, `/projeler/<slug>/`. İngilizce `/en/`, `/en/projects/<slug>/`.
- **Yazı tipi:** Archivo değişken yazı tipi (`wght`, `wdth`), Latin ve Türkçe karakterlere indirgenip `src/assets/fonts`
  altına kondu. `og-*.ttf` dosyaları yalnızca build sırasında paylaşım görselleri için kullanılır, çünkü satori woff2 okuyamıyor.
  Yeni bir karakter gerekiyorsa alt küme yeniden üretilmeli.
- **Pages kaynağı "GitHub Actions" olmalı:** Settings → Pages → Build and deployment → Source.

## Doğruluk ve gizlilik

- Deneyim, rakam, ödül veya bağlantı uydurma. Kaynak Yiğit'in CV'si; çelişki varsa Yiğit'e sor.
- Repo herkese açık. Telefon, adres, anahtar, Etiqa'ya ait kod, ekran görüntüsü veya müşteri adı koyma.
- Orijinal CV'yi repoya ekleme. İçinde telefon ve referansların iletişim bilgileri var. Yalnızca `web-cv.py` çıktısını kullan.
- Ekip arkadaşlarının adlarını ve özel repolardaki kodu yayınlama.
