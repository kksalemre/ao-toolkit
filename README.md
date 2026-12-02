<p align="center">
  <img src="public/logo.jpg" alt="AO Toolkit" width="96" />
</p>

<h1 align="center">AO Toolkit</h1>

<p align="center">
  <strong>Market, crafting, refining, and silver-making companion for Albion Online players.</strong><br />
  <em>Albion Online oyuncuları için canlı piyasa, üretim, ticaret ve kâr hesaplama rehberi.</em>
</p>

<p align="center">
  <a href="#english">English</a> • <a href="#türkçe">Türkçe</a>
</p>

> **Unofficial fan project / Resmi olmayan topluluk projesi.** Not affiliated with Sandbox Interactive GmbH or Albion Online.

---

<a id="english"></a>

## English

### What is AO Toolkit?

**AO Toolkit** helps Albion Online players make quick, profitable market and crafting decisions without juggling spreadsheets. Search any item by name, compare live city prices across **US / EU / Asia**, toggle **Premium (4%)** or **Standard (8%)** tax, check Black Market opportunities, and calculate real profit in seconds — free and with no account required.

### How to Install & Run on Your Computer

1. **Install Node.js** (version 18 or newer) from [nodejs.org](https://nodejs.org/) if you do not have it already.
2. **Download the project:**
   - Click the green **Code** button above and choose **Download ZIP**, then extract the folder — **or** clone it with Git:
     ```bash
     git clone https://github.com/kksalemre/ao-toolkit.git
     cd ao-toolkit
     ```
3. **Install dependencies and start the app** inside the project folder:
   ```bash
   npm install
   npm run dev
   ```
4. **Open the link shown in your terminal** (usually `http://localhost:5173/`) in your web browser.

> Optional: To build a ready-to-host static copy (`dist/`), run `npm run build` and preview it with `npm run preview`.

### How to Use

1. **Pick your setup on the right panel:** choose your Albion server (**US**, **EU**, or **Asia**), select **Premium (4% tax)** or **Standard (8% tax)**, and switch between **English** and **Türkçe** at the top bar.
2. **Choose a tool from the left menu:** search items by name, filter by **Tier (`T1–T8`)** and **Enchant (`.0–.4`)**, or click a quick example.
3. **Run the calculation:** every tool fetches live player-submitted prices and shows a clear summary banner at the top with the best city, net profit, and freshness badge so you can verify recent trade activity before buying or crafting.

### Tools Included

#### Market
- **Price Check** — Compare lowest sell prices, highest buy orders, price freshness, and daily trade volume across Royal Cities and the Black Market.
- **Top Traded Items** — Discover high-volume items with the strongest daily silver turnover.
- **Gold Price** — Track hourly Gold-to-Silver trends from 24 hours up to 90 days.
- **Salvage Calculator** — Check whether salvaging gear returns more silver than selling it directly.
- **Enchant** — Compare upgrading items with Runes, Souls, or Relics against buying them already enchanted.

#### Trading
- **Flip Finder** — Find profitable city-to-city and Royal City-to-Black Market flips with clear profit margins.
- **Portfolio Tracker** — Log your buy and sell trades to follow average cost and profit/loss with live prices.
- **Build Prices** — Pick your full 9-slot gear set and see whether buying in one city or mixing cities saves the most silver.

#### Crafting & Calculators
- **Craft Profit** — Search any craftable item or scan whole categories with city bonuses, Focus, Hideout bonuses, Black Market, internal refining, and journal profits.
- **Refining** — Automatically calculates in the matching Royal City bonus hub and shows the best city to sell refined materials.
- **Transmutation** — Find the cheapest upgrade route across tiers (`T1–T8`) and enchant levels (`.0–.4`) for raw resources.
- **Journals Calculator** — Compare profit across all laborer types and tiers (`T4–T8`).
- **Study Calculator** — Calculate Silver-per-Fame efficiency and how many items you need for your target spec level.

### Data Source

Live market data comes from the community-driven [Albion Online Data Project](https://www.albion-online-data.com/). Always check the freshness indicator before placing large market orders.

---

<a id="türkçe"></a>

## Türkçe

### AO Toolkit Nedir?

**AO Toolkit**, Albion Online oyuncularının karmaşık Excel tablolarıyla uğraşmadan hızlı ve net ticaret kararları almasını sağlayan ücretsiz bir yardımcı araçtır. Eşya adıyla anında arama yapabilir, **US / EU / Asia** sunucularındaki şehir fiyatlarını karşılaştırabilir, **Premium (%4)** veya **Standart (%8)** vergi oranını seçebilir, Black Market fırsatlarını yakalayabilir ve üretim ya da rafine kârınızı saniyeler içinde görebilirsiniz. Hesap açmanız gerekmez.

### Bilgisayarınıza Kurulum ve Çalıştırma

1. Bilgisayarınızda kurulu değilse [nodejs.org](https://nodejs.org/) adresinden **Node.js** (18 veya üzeri) indirip kurun.
2. **Dosyaları bilgisayarınıza indirin:**
   - Sayfanın üstündeki yeşil **Code** butonuna basıp **Download ZIP** ile indirin ve klasörü dışarı çıkarın — **veya** Git ile klonlayın:
     ```bash
     git clone https://github.com/kksalemre/ao-toolkit.git
     cd ao-toolkit
     ```
3. **Klasör içinde terminali açıp gerekli paketleri kurun ve uygulamayı başlatın:**
   ```bash
   npm install
   npm run dev
   ```
4. **Tarayıcınızda açın:** Terminalde görünen bağlantıya (genellikle `http://localhost:5173/`) tıklayın; uygulama tarayıcınızda çalışacaktır.

> İsteğe bağlı: Yayınlanabilir sürüm oluşturmak için `npm run build`, bu sürümü yerel olarak açmak için `npm run preview` komutunu kullanabilirsiniz.

### Nasıl Kullanılır?

1. **Oyuncu ayarlarınızı seçin:** Sağ panelden oyun sunucunuzu (**US**, **EU** veya **Asia**) ve vergi durumunuzu (**Premium %4** veya **Standart %8**) seçin. Üst çubuktan tek tıkla **Türkçe** / **English** geçişi yapabilirsiniz.
2. **Sol menüden aracınızı seçin:** Eşya adını arama kutusuna yazarak, **Tier (`T1–T8`)** ve **Enchant (`.0–.4`)** seçerek veya hazır örneklere tıklayarak eşyanızı belirleyin.
3. **Sonucu inceleyin:** Hesapla butonuna bastığınızda canlı fiyatlar çekilir; en üstteki özet kutusunda en kârlı şehri, net kârı ve fiyatın ne kadar güncel olduğunu gösteren rozeti hemen görürsünüz.

### Uygulamadaki Araçlar

#### Piyasa
- **Fiyat Bak** — Tüm Royal City'lerde ve Black Market'te en düşük satış, en yüksek alış fiyatlarını, veri güncelliğini ve günlük satış hacmini görün.
- **En Çok Satılanlar** — Günlük hacmi yüksek ve en hızlı dönen eşyaları listeleyin.
- **Altın Fiyatı** — 24 saatten 90 güne kadar saatlik Altın / Silver fiyat grafiğini takip edin.
- **Geri Dönüşüm (Salvage)** — Eşyayı satmak mı yoksa parçalayıp gümüşünü almak mı daha kârlı karşılaştırın.
- **Enchant** — Eşyaya Rune, Soul veya Relic basmanın maliyetini doğrudan büyülü satın almayla kıyaslayın.

#### Ticaret
- **Arbitraj (Flip Finder)** — Şehirler arası veya Royal City'den Black Market'e en yüksek kâr marjlı al-sat fırsatlarını bulun.
- **Portföy Takibi** — Alım-satım işlemlerinizi kaydedip ortalama maliyetinizi ve canlı kâr/zarar durumunuzu izleyin.
- **Set Maliyeti** — Silahınızdan bineğinize kadar 9 parçalık buildinizi seçin; tek şehirden mi yoksa parça parça farklı şehirlerden mi almak daha ucuz görün.

#### Üretim & Hesaplama
- **Craft Kârı** — Üretmek istediğiniz eşyayı doğrudan arayın veya kategori taraması yapın; şehir bonusu, Focus, Hideout bonusu, Black Market, içeride rafine ve işçi günlüğü katkısıyla net kârı görün.
- **Rafine** — Ham maddeye uygun bonuslu Royal City oranlarını otomatik uygular ve hangi şehirde satmanın daha kârlı olduğunu gösterir.
- **Dönüştürme (Transmute)** — Kaynakları bir üst tier (`T1–T8`) veya enchant seviyesine (`.0–.4`) dönüştürmenin en ucuz rotasını hesaplar.
- **İşçi Günlükleri** — Tüm işçi türleri ve seviyeleri (`T4–T8`) arasında en kârlı günlük kullanımını karşılaştırır.
- **Study (Fame) Hesapla** — Eşya inceleyerek Fame kasarken 1 Fame'in kaç silver'a mal olduğunu ve hedef seviye için gereken adedi hesaplar.

### Veri Kaynağı

Fiyatlar oyuncu katkılı [Albion Online Data Project](https://www.albion-online-data.com/) üzerinden canlı çekilir. Büyük işlemler yapmadan önce fiyat yanındaki güncellik göstergesini kontrol etmeniz önerilir.

---

## License / Lisans

MIT — [LICENSE](LICENSE)
