# FLIP GRID — Mevcut Sitene Ekleme Kodları

Önce sitenin ana klasöründe `flip-grid` adlı bir klasör aç ve şu 3 öğeyi içine kopyala:

```text
sitenin-klasoru/
├── index.html          (senin mevcut siten)
└── flip-grid/          (yeni klasör)
    ├── index.html
    ├── css/
    │   └── styles.css
    └── js/
        ├── i18n.js
        ├── audio.js
        ├── vfx.js
        ├── levels.js
        └── game.js
```

> **Not (React / Vite / Next.js):** `flip-grid` klasörünü doğrudan `public/flip-grid/` içine koy.

---

## 1. Saf HTML / PHP Siteye Ekleme (Tam Ekran Butonlu — Önerilen)

Oyunun görünmesini istediğin yere aşağıdaki bloğu olduğu gibi yapıştır:

```html
<!-- FLIP GRID Gömülü Oyun Alanı -->
<div id="flipgrid-container" style="max-width: 1120px; margin: 24px auto; font-family: system-ui, sans-serif;">
  <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
    <strong style="font-size: 16px;">FLIP GRID — 3D Blok Bulmacası</strong>
    <button
      type="button"
      onclick="document.getElementById('flipgrid-frame').requestFullscreen()"
      style="padding: 8px 14px; border-radius: 10px; border: none; background: #ea580c; color: #fff; font-weight: 700; cursor: pointer;">
      ⛶ Tam Ekran Oyna
    </button>
  </div>

  <iframe
    id="flipgrid-frame"
    src="/flip-grid/index.html"
    title="FLIP GRID"
    style="width: 100%; height: 820px; border: none; border-radius: 16px; box-shadow: 0 16px 40px rgba(0,0,0,0.2); display: block;"
    allow="autoplay; fullscreen"
    allowfullscreen>
  </iframe>
</div>
```

---

## 2. En Sade Tek Satır Embed (HTML / WordPress / Wix / Blogger)

Eğer oyunu Netlify / Vercel üzerine yüklediysen `src` kısmına kendi canlı linkini yaz (ör. `https://flip-grid.netlify.app`):

```html
<iframe
  src="/flip-grid/index.html"
  title="FLIP GRID"
  style="width: 100%; max-width: 1120px; height: 820px; border: none; border-radius: 16px; display: block; margin: 0 auto;"
  allow="autoplay; fullscreen"
  allowfullscreen>
</iframe>
```

---

## 3. React / Next.js / Vite Bileşeni (`FlipGridGame.jsx`)

`flip-grid` klasörünü `public/flip-grid/` içine koyduktan sonra şu bileşeni istediğin sayfada çağırabilirsin:

```jsx
import { useRef } from "react";

export default function FlipGridGame() {
  const iframeRef = useRef(null);

  const openFullscreen = () => {
    if (iframeRef.current?.requestFullscreen) {
      iframeRef.current.requestFullscreen();
    }
  };

  return (
    <div style={{ maxWidth: 1120, margin: "24px auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <strong>FLIP GRID — 3D Block Puzzle</strong>
        <button
          type="button"
          onClick={openFullscreen}
          style={{
            padding: "8px 14px",
            borderRadius: 10,
            border: "none",
            background: "#ea580c",
            color: "#fff",
            fontWeight: 700,
            cursor: "pointer"
          }}
        >
          ⛶ Tam Ekran
        </button>
      </div>

      <iframe
        ref={iframeRef}
        src="/flip-grid/index.html"
        title="FLIP GRID"
        allow="autoplay; fullscreen"
        allowFullScreen
        style={{
          width: "100%",
          height: 820,
          border: "none",
          borderRadius: 16,
          boxShadow: "0 16px 40px rgba(0,0,0,0.2)",
          display: "block"
        }}
      />
    </div>
  );
}
```

---

## 4. Sadece Butonla Ayrı Tam Ekran Sayfada Açma

Oyunu sayfanın içine gömmek yerine bir **"Oyna"** butonu koymak istersen:

```html
<a
  href="/flip-grid/index.html"
  target="_blank"
  rel="noopener noreferrer"
  style="display: inline-block; padding: 12px 24px; border-radius: 12px; background: linear-gradient(135deg, #ea580c, #d97706); color: #fff; font-weight: 800; text-decoration: none;">
  🎮 FLIP GRID Oyna
</a>
```
