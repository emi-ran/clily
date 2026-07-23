# Clily

[English](README.md) | Türkçe

`clily`, doğal dille yazdığın isteği tek bir shell komutuna dönüştürür, seçili moda göre yerel güvenlik kontrolleri uygular ve sonra çalıştırıp çalıştırmamayı sana bırakır.

![Clily komut önizleme ve çalıştırma akışı](assets/preview-run.png)

NPM paket adı: `@emiran/clily`
CLI komutu: `clily`

## Neden Clily?

- Normal cümlelerle terminal komutu üretir
- Seçili mod izin verdiğinde model ile terminal arasına yerel güvenlik katmanı koyar
- Komutu çalıştırmadan önce önizleme gösterir
- Son komut sonucu ve yerel geçmişi bağlam olarak kullanabilir
- Windows, macOS ve Linux'ta çalışır

## Özellikler

- Gemini, Groq, OpenAI ve OpenRouter provider desteği
- İnteraktif setup wizard
- Güvenlik modları: `safe`, `balanced`, `auto`, `expert`
- Yerel `allowlist`, `warnlist`, `denylist`
- Güvenli yerel API key saklama
- CLI üzerinden config yönetimi
- `clily config doctor` ile config sağlık kontrolü
- Daha okunur terminal önizlemesi ve onay akışı

## Platform Desteği

- Windows: PowerShell ve CMD
- macOS: bash ve zsh
- Linux: bash ve zsh

Clily aktif shell'i algılar ve modele shell'e uygun komut istemeye çalışır.

## Kurulum

Gereksinim: Node.js `>=20.11.0`

```bash
npm install -g @emiran/clily
```

Clily, normal komutları geciktirmeden en fazla 24 saatte bir npm üzerinde yeni
sürüm kontrolü yapar. Güncelleme bulursa sonraki interaktif çalıştırmada güncelleme
komutuyla birlikte tek seferlik bir bildirim gösterir. Kontrolü kapatmak için
`CLILY_DISABLE_UPDATE_CHECK=1` kullanabilirsin.

## Hızlı Başlangıç

İlk önce setup çalıştır:

```bash
clily --setup
```

İstersen setup'ı daha sonra tekrar şu komutla da açabilirsin:

```bash
clily setup
```

![Clily setup akışı](assets/setup-flow.png)

Günlük ayar değişiklikleri için ok tuşlarıyla kullanılan interaktif menüyü aç:

```bash
clily settings
```

Sonra deneyebilirsin:

```bash
clily "git status göster"
clily "ruby kurulu mu"
clily "çalışan docker containerlarını listele"
```

Yerel kurallar izin veriyorsa doğrudan çalıştırmayı da kullanabilirsin:

```bash
clily "node sürümünü göster" --run
```

`--run`, güvenlik modun izin veriyorsa üretilen komutu çalıştırır.

## Nasıl Çalışır?

1. Doğal dilde isteğini yazarsın.
2. Clily seçili modele tek bir shell komutu ürettirir.
3. Üretilen komut aktif güvenlik modu ve yerel güvenlik kurallarıyla değerlendirilir.
4. Komut, risk ve gerekçe ile birlikte önizleme gösterilir.
5. Komutu çalıştırabilir, düzenleyebilir, panoya kopyalayabilir veya iptal edebilirsin. Düzenlenen komut çalıştırılmadan önce yeniden denetlenir.

Clily'nin dilini veya güvenlik modunu değiştirmek gibi Clily'nin kendisiyle ilgili istekler modele tahmin ettirilmeden yerel olarak işlenir. Modelin ürettiği `clily config` komutları da çalıştırılmadan önce Clily'nin desteklediği komut kataloğuna göre doğrulanır.

## Güvenlik Modeli

Clily üç yerel kural grubu kullanır:

- `allowlist`: güvenilen komutlar
- `warnlist`: onay istemesi gereken komutlar
- `denylist`: engellenmesi gereken komutlar

Güvenlik modları:

`--run` kullanılmadığında bütün modlar önizleme eylem menüsünü göstermeye devam eder. Seçilen mod, yerel güvenlik denetimini ve `--run` seçeneğinin hangi durumlarda onayı atlayabileceğini belirler.

- `safe`: `--run` verilse bile çalıştırmadan önce her zaman sorar
- `balanced`: `--run` ile güvenli listedeki komutları doğrudan çalıştırabilir, diğerlerinde sorar
- `auto`: `--run` ile düşük riskli komutları yerel bir kural engellemedikçe çalıştırır
- `expert`: yerel güvenlik kontrollerini atlar ve modelden ham komut ister; `--run` yoksa yine sorar

`expert` modu yerel `allowlist`, `warnlist` ve `denylist` denetimini kapatır. Yerel safety katmanı olmadan çalışmak isteyen kullanıcılar içindir. Doğrudan çalıştırma için yine `--run` gerekir.

Mevcut publish kararlılığı notu:

- `ai` sürümü `6.0.175` olarak sabitlendi
- `google-logging-utils` `1.1.2` sürümüne override edildi
- `@ai-sdk/provider-utils`, `@ai-sdk/google`, `@ai-sdk/groq` ve `@ai-sdk/openai` için `4.0.26` sürümüne override edildi

Örnek kural yönetimi:

```bash
clily safety allow list
clily safety allow add "git status"
clily safety warn add "docker rm *"
clily safety deny add "rm -rf *"
```

## Konfigürasyon

Normal ayarlar için interaktif menüyü kullan:

```bash
clily settings
```

Bu menüden dil, sağlayıcı ve model, güvenlik modu, gizlilik ve geçmiş davranışı ile yerel güvenlik kuralları değiştirilebilir.

`config` komutları script ve otomasyon kullanımı için korunur:

```bash
clily config show
clily config path
clily config doctor
clily config set mode safe
clily config set mode balanced
clily config set mode auto
clily config set mode expert
clily config set provider.name groq
clily config set provider.model openai/gpt-oss-20b
clily config set provider.apiKey YOUR_KEY
```

`language` ve `locale`, standart `lang` ayar yolunun kullanıcı dostu alias'ları olarak kabul edilir.
`clily config doctor`, kurulum, config ve API key ile ilgili yaygın sorunları kontrol eder.

![Clily config görünümü](assets/config-overview.png)

## Gizlilik ve Secret Storage

- secret benzeri değerler modele gitmeden önce maskelenebilir
- shell history açılabilir, sınırlanabilir veya kapatılabilir
- son komut sonucu yerel bağlam olarak tekrar kullanılabilir

## Provider'lar

### Gemini

- setup sırasında model seçimi yapılabilir

### Groq

- şu an en iyi sonuç genelde `openai/gpt-oss-20b` ve `openai/gpt-oss-120b` ile alınır

### OpenAI

- varsayılan olarak `gpt-4o-mini` ile gelir

### OpenRouter

- setup sırasında model seçimi yapılabilir

## Dokümanlar

- [English README](README.md)
- [Contributing Guide](CONTRIBUTING.md)

## Geliştirme

Lokal geliştirme için:

```bash
npm install
npm run check
npm run build
npm run test
npm run dev -- --setup
```

Paket ön kontrolü:

```bash
npm pack
```

## Katkı

Issue ve pull request açabilirsin.

- bug ve feature request için GitHub Issues kullan
- kod katkısı için pull request aç
- PR açmadan önce şunları çalıştır:

```bash
npm run check
npm run build
npm run test
```

Daha fazla bilgi: [CONTRIBUTING.md](CONTRIBUTING.md)

## Destek

Bir şey yanlış veya kafa karıştırıcı görünüyorsa:

- bug veya beklenmeyen davranış için issue aç
- döküman veya setup problemi için issue aç
- mümkünse platform, shell, provider ve çalıştırdığın komutu ekle

## Lisans

[MIT](LICENSE)
