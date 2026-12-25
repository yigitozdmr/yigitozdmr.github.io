# yigitozdmr.github.io

Yiğit Özdemir'in kişisel sitesi: https://yigitozdmr.github.io

Siteyi bir denetim robotu gezdiriyor: sayfa kaydıkça 3B bir gece dünyasında yol alıyor, lidarıyla çevresini haritaya
ekliyor. İstersen robotu kendin sürüp tesisteki üç sızıntıyı bulabilirsin.

Astro ve three.js ile yazıldı. Türkçe ve İngilizce, açık ve koyu temalı. İçerik `src/content` altındaki YAML
dosyalarında, 3B dünya `src/world` altında.

```bash
npm install
npm run dev      # http://localhost:4321
npm run check    # tip kontrolü, testler, build, bağlantı ve SEO kontrolü
```

`main` dalına giren her değişiklik GitHub Actions ile yayınlanır. Teknik kararlar ve içerik ekleme adımları
[CLAUDE.md](CLAUDE.md) dosyasında.

Yazı tipi [Archivo](https://github.com/Omnibus-Type/Archivo), SIL Open Font License ile kullanılıyor (`src/assets/fonts/OFL.txt`).
