---
paths:
  - "src/proxy.ts"
  - "src/lib/{i18n,page,presentation,seo}.ts"
  - "src/app/{sitemap,robots}.ts"
  - "src/app/*/layout.tsx"
  - "src/app/*/{news,products}/*/page.tsx"
  - "next.config.ts"
---

- Dil seçiminde kayıtlı tercih → Accept-Language → en sırasını ve proxy istisnalarını koru. İç URL için localePath, dil geçişinde switchLocalePath kullan. Sunum modunda iç sayfanın ana sayfaya dönüşünü içerik testi sayma.
- Route değişirse await params, locale/slug doğrulaması, notFound, generateStaticParams ve mevcut Suspense sınırlarını incele. Statik sayfalar için sitemap listesini de kontrol et.
- pageMetadata, canonical, hreflang, x-default, INDEXABLE ve eski WordPress yönlendirmelerini koru. Her iki dilde hedef URL ve beklenen içeriği doğrula.
