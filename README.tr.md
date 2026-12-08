# Clily

[English](README.md) | Türkçe

**Komutu yanlış mı yazdın? `clily "düzelt"` de.** `clily`, normal cümleyle yazdığın isteği PowerShell, CMD, bash ve zsh komutuna çevirir, önce gösterir, onaylarsan çalıştırır. Windows'ta terminal ekranındaki yazıyı da okuyabilir; hatayı kopyalaman gerekmez.

```text
C:\>gti status
'gti' is not recognized as an internal or external command

C:\>clily "komutun doğrusunu gir"
  git status        <- bak, sonra çalıştır ya da vazgeç
```

```bash
npm install -g @emiran/clily
clily setup
```

Ekran okuma yalnız Windows'ta çalışır ve varsayılan olarak kapalıdır, çünkü ekranda görünenler model sağlayıcına gönderilir:

```bash
clily config set privacy.readScreen true
```

![Clily komut önizleme ve çalıştırma akışı](assets/preview-run.png)

NPM paket adı: `@emiran/clily`
CLI komutu: `clily`

## Neden Clily?

- **Hatayı düzeltir ve açıklar:** ekrandakine (Windows) ya da çalıştırdığı son komuta bakar
- **Takip sorusu sorabilirsin:** son konuşmaları ve komut çıktılarını hatırlar
- **Soru da sorabilirsin:** "git rebase ne yapar" yazınca komut değil cevap gelir
- **Kontrol sende:** çalıştırmadan önce önizleme; `expert` modunu seçmedikçe yerel güvenlik kontrolleri
- **Modeli sen seç:** Gemini, Groq, OpenAI, OpenRouter ya da OpenAI uyumlu herhangi bir API
- **Türkçe ve İngilizce** arayüz

## Özellikler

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

Gereksinim: Node.js `>=22.22.2`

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
2. Clily seçili modele tek bir shell komutu ürettirir. Sohbet ve genel sorular doğrudan cevaplanır, çalıştırılacak komut üretilmez.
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

Korunan modlarda shell operatörleri, shell sarmalayıcıları, find delete/exec işlemleri ve tam yol kullananlar dahil yaygın yıkıcı komutlar, denylist tarafından engellenmedikçe onay gerektirir. Kurallar komut parçalarına ve yaygın yetki öneklerinin arkasına uygulanır; bu kontrol tam bir shell ayrıştırıcısı değildir.

`expert` modu yerel `allowlist`, `warnlist` ve `denylist` denetimini kapatır. Yerel safety katmanı olmadan çalışmak isteyen kullanıcılar içindir. Doğrudan çalıştırma için yine `--run` gerekir.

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

API anahtarları makine ve kullanıcı bilgilerinden türetilen bir anahtarla şifrelenir; aynı kullanıcı olarak çalışan programlara karşı koruma sağlamaz. Maskeleme yaklaşık kurallara dayanır.

- secret benzeri değerler modele gitmeden önce maskelenebilir
- takip soruları çalışsın diye son 24 saatteki en fazla 10 konuşma, ayar dosyasının yanındaki `conversation.json` içinde tutulur; geçmiş gönderimi kapalıysa bu da kapanır
- isteğe bağlı, varsayılan kapalı (`privacy.readScreen`, yalnız Windows): clily terminalde o an görünen yazıyı okuyup istekle gönderir, böylece "komutun doğrusunu gir" diyebilirsin; maskeleme kalıba dayalıdır, ekrandaki her şey sağlayıcıya gidebilir
- shell history açılabilir, sınırlanabilir veya kapatılabilir
- son komut sonucu yerel bağlam olarak tekrar kullanılabilir

## Provider'lar

Varsayılan model yoktur; kurulumda siz seçersiniz.

### Gemini

- setup sırasında model seçimi yapılabilir

### Groq

- şu an en iyi sonuç genelde `openai/gpt-oss-20b` ve `openai/gpt-oss-120b` ile alınır

### OpenAI

- model seçimi kurulumda yapılır

### OpenAI uyumlu (özel adres)

9router, Ollama, LM Studio veya kendi proxy'niz için kullanılır. Kurulum adresi
(ör. `http://localhost:11434/v1`), isteğe bağlı API anahtarını ve modeli sorar.
Adres değişince kayıtlı anahtar silinir.

```bash
clily config set provider.name custom
clily config set provider.baseUrl http://localhost:11434/v1
clily config set provider.model MODEL_ADI
```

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
