---
paths:
  - "src/content/**/*.json"
  - "src/lib/content.ts"
  - "scripts/avt-content.mjs"
---

- EN tip referansı. TR'de aynı anahtarları koru. Tek dilde metin düzeltirken diğer dili gereksiz yere değiştirme. Ortak veriler shared/site.json içindedir. {{token}} adlarını ve getContent, getProducts, getPosts sözleşmelerini koru.
- products.items ve news.posts kayıtlarını slug ile eşleştir. Her koleksiyonda benzersiz ve iki dilde aynı slug kümesi gerekir. Haber gövdelerinin uzunlukları değişebilir. Blokları kendi dilindeki render mantığına göre doğrula.
- Yeni ürün/haberde statik parametreleri, liste ve detayları, sitemap'i kontrol et. Ürünlerde menü ve footer'ı da kontrol et. Slug değişirse eski bağlantıları ve diğer referansları ara.
- Haber alanı için `news.posts.<slug>.title`, ortak değer için `site.tokens.airlines` biçimini kullan. Düzenleme öncesi ilgili kaynak kesitini ve tüketicisini oku.
