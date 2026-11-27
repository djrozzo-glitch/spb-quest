# Моховая

Браузерный 3D-квест о Петербурге 1990-х. В первом задании «Снимок без адреса» нужно найти место по записке фотографа, сверить номер дома и снять ворота с улицы. Действие начинается у перекрёстка Моховой с Пестеля. В главном меню есть свободная прогулка.

## Запуск

Открой [игру на GitHub Pages](https://djrozzo-glitch.github.io/spb-quest/) в настольном браузере с WebGL 2. Для игры без интернета скачай [автономный HTML](play/mokhovaya-quest.html) кнопкой **Download raw file** в GitHub.

Для разработки нужен Node.js 20.19+ или 22.12+.

```sh
npm ci
npm run dev
```

`npm run build` проверяет TypeScript и собирает статическую версию в `dist`. HTML-шаблон игры находится в `src/index.html`.

GitHub Pages публикует корень ветки `main`. После изменений в игре выполни `npm run build:offline` и добавь в коммит сгенерированные `index.html` и `play/mokhovaya-quest.html` вместе с исходниками.

## Управление

- WASD — ходьба. Для обзора используй мышь или ← → и Page Up / Page Down.
- J — записная книжка. E — осмотреть ворота. F — сделать снимок.
- Esc — пауза.

## Источники

- [Адресный атлас Моховой](research/mokhovaya-atlas.html)
- [Карта домов с фото и чертежами](research/mokhovaya-map.html)
- [Современные контуры зданий и улиц в GeoJSON](research/mokhovaya-area.geojson)
- [Улица, 1991 год](https://pastvu.com/p/1600143)
- [Ворота №27–29, 1993 год](https://russiainphoto.ru/photos/227241/)

Контуры © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. История вымышлена. Высоты, фасады и отделка в 3D приближённые. Архивные снимки открываются у источников.

Предыдущие версии находятся в [prototypes](prototypes) и [play](play). Каталог исторических материалов о «Тоннеле» лежит в [research](research/tunnel-references.html).
