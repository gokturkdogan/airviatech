@AGENTS.md

# AirviaTech

- Türkçe, kısa yanıtla. npm, Next App Router, strict TS. Kapsamı ve kullanıcı değişikliklerini koru. Hedefli edit yap; ilgisiz refactor/format/soyutlama yok.
- Önce hedefi ve kullanım yerlerini ara. İlgili satırları oku, belirsizlikte genişlet. Değişmemiş dosyayı ve aynı aramayı tekrarlama. Ağacı, üretilmiş dosyaları, kilidi, modelleri ve büyük JSON'ları gerekmedikçe dökme.
- Sayfa ve layout → src/app/[locale], tema → src/app/globals.css, içerik → src/lib/content.ts. Tek EN/TR alanı için `node scripts/avt-content.mjs get products.items.airviatech-api.tagline` kullan. Diğer alan örneği `home.hero.titleTop`.
- UI değişikliğinde EN/TR, mobil ve masaüstünü doğrula. Görseli headless Chrome `--screenshot` ile al. İç sayfa testinde src/lib/presentation.ts ve son URL'yi kontrol et. İstenmeden modu değiştirme.
- Kod değişince ilgili davranışı doğrula, içerikte ayrıca `node scripts/avt-content.mjs check` çalıştır. Teslim öncesi `npm run lint` ve `npm run build`. Uzun çıktıyı geçici dosyaya al, uyarı/hata kesitini incele, sonra sil. Hata ve çıkış kodlarını koru.
- Subagent'ı yalnız bağımsız büyük araştırmada, dar görevle kullan. Kodu tekrarlamadan sonucu, açık riskleri, çalışmayan kontrolleri bildir.
- Özetlerken hedefi, kullanıcı kararlarını, kısıtları, değişen yolları, kontrol sonuçlarını, açık hataları ve kalan işi koru. Eski log/kodu taşıma.
