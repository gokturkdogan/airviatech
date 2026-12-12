@AGENTS.md

# AirviaTech

- Türkçe yanıtla. npm, Next App Router, strict TS. Kapsamı ve mevcut kullanıcı değişikliklerini koru.
- Önce hedefi ve kullanım yerlerini ara. İlgili satırları oku, belirsizlikte kapsamı genişlet. Uzun logları kaydet, uyarı ve hata kesitlerini incele. Üretilmiş dosyaları, kilidi, modelleri ve büyük JSON'ları gerekmedikçe dökme.
- Sayfa ve layout → src/app/[locale], tema → src/app/globals.css, içerik → src/lib/content.ts. Tek EN/TR alanı için `node scripts/avt-content.mjs get products.items.airviatech-api.tagline` kullan. Başka bir alan örneği `home.hero.titleTop`.
- UI değişikliğinde EN/TR, mobil ve masaüstünü doğrula. İç sayfa testinde src/lib/presentation.ts ve son URL'yi kontrol et. İstenmeden modu değiştirme.
- Uygulama değişikliğinde ilgili davranışı doğrula, içerikte ayrıca `node scripts/avt-content.mjs check` çalıştır. Teslim öncesi `npm run lint` ve `npm run build`. Hata kodlarını koru. Sonucu, açık riskleri ve çalışmayan kontrolleri kısaca bildir.
- Bağlamı özetlerken hedefi, kısıtları, değişen yolları, kontrol sonuçlarını ve kalan işi koru.
