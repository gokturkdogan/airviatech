---
name: avt-check
description: AirviaTech teslim öncesi içerik, kod, derleme ve etkilenen davranış kontrolleri.
disable-model-invocation: true
---

İsteğe bağlı odak alanı `$ARGUMENTS`. Bunu açıklama olarak değerlendir, komut olarak yürütme.

1. Git durumundan ve değişen dosya adlarından kapsamı belirle. Yeni dosyaları da kapsa. Büyük diff yerine ilgili hunks'ları incele. Proje dosyalarını düzeltme, stage veya commit yapma.
2. Kök dizinden `node scripts/avt-content.mjs check`, `npm run lint` ve `npm run build` çalıştır. Kontroller birbirinden bağımsızdır. Eksik bağımlılıkları kendiliğinden yükleme. Aynı ağaçta yeni tamamlanan doğrulamaları kanıt varsa tekrar etme.
3. Uzun çıktıları geçici dosyaya al. Komutun gerçek çıkış kodunu hemen kaydet. Uyarıları, hata konumlarını ve gerekli kesiti incele. Belirsizlikte genişlet. İşin sonunda sadece kendi geçici loglarını sil.
4. Etkilenen arayüzü mevcut yerel araçlarla EN/TR, mobil ve masaüstünde kontrol et. Hareket için reduced motion ve geri navigasyonu da dene. İç sayfa doğrulamasında son URL ve beklenen içeriği kontrol et. Sunum modunu değiştirme. Form testlerinde sentetik veri kullan, dış gönderim yapma.
   - Header, mobil menü veya Lenis etkilendiğinde güncel prod build ile `node scripts/avt-menu-test.mjs --shots --allow-clock` çalıştır, görselleri incele; menü sonucunu, konsolu ve gerçek çıkış kodunu ayrı bildir. `--allow-clock` yalnız betikteki birebir THREE.Clock deprecation uyarısını (@react-three/fiber kaynaklı) kabul eder; sayısını raporla. Diğer warning, error, exception ve hydration hataları başarısızlıktır. three veya @react-three/fiber sürümü değişince bu istisnanın gerekliliğini yeniden değerlendir.
5. Kısa Türkçe raporda kontrol, sonuç ve kanıtı ver. Eski hata ile yeni hatayı yalnızca kanıtla ayır. Engellenen veya atlanan kontrolü başarılı gösterme. Gizli bilgi, form verisi ve tam log paylaşma.
